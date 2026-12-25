// Backend di perangkat: dipakai bila server tidak punya DATABASE_URL (seperti aplikasi lama
// yang menyimpan data di browser). Meniru endpoint /api/* dengan aturan bisnis yang sama.
import { z } from "zod";
import { remote } from "./client";
import { startOfDayWib } from "./format";
import {
  buildReport,
  shiftCash,
  consignmentTransition,
  DEFAULT_PRODUCTS,
  DEFAULT_SETTINGS,
  HttpError,
  onlineToOrder,
  orderTransition,
  parseItems,
  priceOrder,
  toCsv,
} from "./logic";
import { consignmentBody, consignmentPatch, orderAction, orderBody, productBody, settingsBody, zodMessage } from "./schemas";
import type { Consignment, Expense, OnlineOrder, Order, Product, Settings, Shift, StockItem, StockOverview } from "./types";

type StoredOrder = Order & { ref: string; cleared: boolean };
type StoredProduct = Product & { active: boolean };
type StoredStockItem = StockItem & { active: boolean };
type StoredRecipe = { id: number; productId: number; stockItemId: number; qtyPer: number };
type LocalData = {
  v: 1;
  settings: Settings;
  products: StoredProduct[];
  orders: StoredOrder[];
  consignments: Consignment[];
  shifts: Shift[];
  expenses: Expense[];
  stockItems: StoredStockItem[];
  recipes: StoredRecipe[];
  seq: { product: number; order: number; consignment: number; shift: number; expense: number; stock: number; recipe: number };
};

const DB_NAME = "bianglala-kasir";
const STORE = "kv";
const KEY = "data";

let opening: Promise<IDBDatabase> | undefined;
function openDb() {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  opening.catch(() => (opening = undefined));
  return opening;
}

function storageError(e: DOMException | null) {
  return e?.name === "QuotaExceededError"
    ? new Error("Penyimpanan perangkat penuh. Unduh cadangan di tab Toko, lalu hapus foto menu yang besar.")
    : new Error("Data gagal disimpan di perangkat. Muat ulang halaman, lalu coba lagi.");
}

/** Baca-ubah-tulis dalam satu transaksi IndexedDB, sehingga aman walau kasir dibuka di beberapa tab. */
async function run<T>(write: boolean, fn: (d: LocalData) => T): Promise<T> {
  let db: IDBDatabase;
  try {
    db = await openDb();
  } catch {
    throw new Error("Browser ini tidak mengizinkan penyimpanan data. Matikan mode penyamaran, lalu muat ulang.");
  }
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, "readwrite");
    const store = t.objectStore(STORE);
    let result: T;
    let failure: unknown;
    const req = store.get(KEY);
    req.onsuccess = () => {
      try {
        const data = (req.result as LocalData | undefined) ?? seed();
        result = fn(data);
        if (write || !req.result) store.put(data, KEY);
      } catch (e) {
        failure = e;
        t.abort();
      }
    };
    t.oncomplete = () => resolve(result);
    t.onabort = () => reject(failure ?? storageError(t.error));
  });
}

/* ---------- Data awal + impor dari aplikasi lama (localStorage) ---------- */

function readJson(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}
const list = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]).filter((x) => x && typeof x === "object") : []);
const text = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const int = (v: unknown) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 1_000_000_000) : 0;
};
const isoFrom = (ms: unknown) => {
  const d = new Date(Number(ms));
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
};
function guessCategory(name: string) {
  const n = name.toLowerCase();
  if (n.includes("paket")) return "Paket";
  if (n.includes("popcorn")) return "Popcorn";
  if (n.includes("arum")) return "Arum Manis";
  return "Lainnya";
}

function seed(): LocalData {
  const d: LocalData = {
    v: 1,
    settings: { ...DEFAULT_SETTINGS },
    products: [],
    orders: [],
    consignments: [],
    shifts: [],
    expenses: [],
    stockItems: [],
    recipes: [],
    seq: { product: 0, order: 0, consignment: 0, shift: 0, expense: 0, stock: 0, recipe: 0 },
  };

  const legacyMenu = list(readJson("bianglala_menu"))
    .map((m) => ({ name: text(m.nama, 100), price: int(m.harga) }))
    .filter((m) => m.name && m.price);
  const menu = legacyMenu.length
    ? legacyMenu.map((m) => ({
        ...m,
        category: guessCategory(m.name),
        image: DEFAULT_PRODUCTS.find((p) => p.name === m.name)?.image ?? null,
      }))
    : DEFAULT_PRODUCTS;
  for (const p of menu) d.products.push({ ...p, id: ++d.seq.product, active: true });

  for (const w of list(readJson("bianglala_wait")).reverse()) {
    const createdAt = isoFrom(w.id);
    const total = int(w.total);
    d.orders.push({
      id: ++d.seq.order,
      ref: `lama-antrean-${text(w.id, 30)}-${d.seq.order}`,
      channel: "kasir",
      queueNo: int(String(w.no ?? "").replace(/\D/g, "")) || null,
      customer: text(w.nama, 80) || "Umum",
      note: text(w.catatan, 300),
      items: parseItems(w.pesanan, d.products),
      subtotal: total,
      discount: 0,
      total,
      payment: w.bayar === "QRIS" ? "QRIS" : "Cash",
      received: total,
      status: w.status === "SELESAI" ? "SELESAI" : "ANTRI",
      createdAt,
      paidAt: createdAt,
      cleared: false,
    });
  }

  for (const w of list(readJson("bianglala_warung")).reverse()) {
    const qty = int(w.qtyTitip);
    const price = int(w.harga);
    if (!qty || !price) continue;
    const createdAt = isoFrom(w.id);
    const settled = w.status === "LUNAS";
    d.consignments.push({
      id: ++d.seq.consignment,
      shop: text(w.nama, 100) || "Warung",
      wa: text(w.wa, 30),
      product: text(w.produk, 100) || "-",
      price,
      qty,
      returned: Math.min(qty, int(w.qtyRetur)),
      status: settled ? "LUNAS" : "AKTIF",
      createdAt,
      settledAt: settled ? createdAt : null,
    });
  }
  return d;
}

/* ---------- Kueri ---------- */

const newest = (a: { createdAt: string }, b: { createdAt: string }) => Date.parse(b.createdAt) - Date.parse(a.createdAt);
const publicProduct = ({ id, name, price, category, image }: StoredProduct): Product => ({ id, name, price, category, image });

function ordersSince(d: LocalData, from: Date) {
  const start = from.getTime();
  return d.orders
    .filter((o) => Date.parse(o.createdAt) >= start || (o.paidAt && Date.parse(o.paidAt) >= start))
    .sort(newest);
}
const settledSince = (d: LocalData, from: Date) =>
  d.consignments.filter((c) => c.status === "LUNAS" && c.settledAt && Date.parse(c.settledAt) >= from.getTime());

function deductLocal(d: LocalData, items: { productId: number | null; qty: number }[]) {
  for (const r of d.recipes) {
    const qty = items.filter((i) => i.productId === r.productId).reduce((a, i) => a + i.qty, 0);
    if (!qty) continue;
    const item = d.stockItems.find((x) => x.id === r.stockItemId);
    if (item) item.qty = Math.max(0, item.qty - qty * r.qtyPer);
  }
}
function shiftSummary(d: LocalData, shift: Shift) {
  const sums = shiftCash(shift, d.orders, d.expenses.filter((e) => e.shiftId === shift.id), new Date());
  return { ...shift, ...sums, difference: shift.countedCash === null ? null : shift.countedCash - sums.expectedCash };
}

function nextQueueNo(d: LocalData) {
  const today = startOfDayWib().getTime();
  return Math.max(0, ...d.orders.filter((o) => Date.parse(o.createdAt) >= today).map((o) => o.queueNo ?? 0)) + 1;
}

function find<T extends { id: number }>(rows: T[], id: number | null, what: string) {
  const row = rows.find((r) => r.id === id);
  if (!row) throw new HttpError(404, `${what} tidak ditemukan.`);
  return row;
}

/* ---------- Router: meniru /api/* ---------- */

async function handle(url: string, method: string, body: unknown): Promise<unknown> {
  const u = new URL(url, location.origin);
  if (u.pathname === "/api/stock/recipes") return handleRecipe(u, method, body);
  const [, , resource = "", rawId] = u.pathname.split("/");
  const id = rawId ? Number(rawId) : null;
  const iso = new Date().toISOString();

  switch (`${method} ${resource}${rawId ? "/:id" : ""}`) {
    case "GET settings":
      return run(false, (d) => d.settings);
    case "PUT settings": {
      const s = settingsBody.parse(body);
      return run(true, (d) => (d.settings = s));
    }

    case "GET products":
      return run(false, (d) => d.products.filter((p) => p.active).map(publicProduct));
    case "POST products": {
      const p = productBody.parse(body);
      return run(true, (d) => {
        const row = { ...p, id: ++d.seq.product, active: true };
        d.products.push(row);
        return publicProduct(row);
      });
    }
    case "PATCH products/:id": {
      const p = productBody.parse(body);
      return run(true, (d) => {
        const row = find(d.products.filter((x) => x.active), id, "Menu");
        Object.assign(row, p);
        return publicProduct(row);
      });
    }
    case "DELETE products/:id":
      return run(true, (d) => {
        const row = d.products.find((x) => x.id === id);
        if (row) row.active = false;
        return { ok: true };
      });

    case "GET orders":
      return run(false, (d) => {
        const today = startOfDayWib().getTime();
        return d.orders
          .filter(
            (o) =>
              o.queueNo &&
              o.status !== "BATAL" &&
              !o.cleared &&
              (o.status === "ANTRI" || Date.parse(o.createdAt) >= today),
          )
          .sort(newest);
      });
    case "POST orders": {
      const input = orderBody.parse(body);
      return run(true, (d) => {
        const existing = d.orders.find((o) => o.ref === input.ref);
        if (existing) return existing;
        const v = priceOrder(input, d.products, input.queue ? nextQueueNo(d) : null, iso);
        const row: StoredOrder = { ...v, id: ++d.seq.order, createdAt: iso, cleared: false };
        d.orders.push(row);
        if (row.paidAt) deductLocal(d, row.items);
        return row;
      });
    }
    case "PATCH orders/:id": {
      const action = orderAction.parse(body);
      return run(true, (d) => {
        const o = find(d.orders, id, "Transaksi");
        const updated = Object.assign(o, orderTransition(o, action, iso));
        if (action.action === "pay") deductLocal(d, o.items);
        return updated;
      });
    }
    case "DELETE orders":
      return run(true, (d) => {
        for (const o of d.orders) if (o.status === "SELESAI" && o.queueNo) o.cleared = true;
        return { ok: true };
      });

    case "GET consignments":
      return run(false, (d) =>
        [...d.consignments].sort((a, b) => a.status.localeCompare(b.status) || newest(a, b)).slice(0, 300),
      );
    case "POST consignments": {
      const c = consignmentBody.parse(body);
      return run(true, (d) => {
        const row: Consignment = { ...c, id: ++d.seq.consignment, returned: 0, status: "AKTIF", createdAt: iso, settledAt: null };
        d.consignments.push(row);
        return row;
      });
    }
    case "PATCH consignments/:id": {
      const input = consignmentPatch.parse(body);
      return run(true, (d) => {
        const c = find(d.consignments, id, "Titipan");
        return Object.assign(c, consignmentTransition(c, input, iso));
      });
    }
    case "DELETE consignments/:id":
      return run(true, (d) => {
        d.consignments = d.consignments.filter((c) => c.id !== id);
        return { ok: true };
      });

    case "GET report": {
      const days = [1, 7, 30].includes(Number(u.searchParams.get("days"))) ? Number(u.searchParams.get("days")) : 1;
      const from = startOfDayWib(days - 1);
      return run(false, (d) => buildReport(ordersSince(d, from), settledSince(d, from), days, from));
    }

    case "GET shifts": {
      return run(false, (d) => {
        const history = [...d.shifts].sort((a, b) => Date.parse(b.openedAt) - Date.parse(a.openedAt)).slice(0, 30).map((sh) => shiftSummary(d, sh));
        return { current: history.find((sh) => sh.status === "open") ?? null, history };
      });
    }
    case "POST shifts": {
      const input = (z.object({ openingCash: z.number().int().min(0), note: z.string().max(200) }).parse(body));
      return run(true, (d) => {
        if (d.shifts.some((sh) => sh.status === "open")) throw new HttpError(409, "Kas masih dibuka. Tutup kas yang sedang berjalan dulu.");
        const row: Shift = { id: ++d.seq.shift, openedBy: 1, openedAt: iso, openingCash: input.openingCash, status: "open", closedBy: null, closedAt: null, countedCash: null, note: input.note };
        d.shifts.push(row);
        return row;
      });
    }
    case "POST shifts/:id/close": {
      const input = z.object({ countedCash: z.number().int().min(0), note: z.string().max(200) }).parse(body);
      return run(true, (d) => {
        const row = d.shifts.find((sh) => sh.id === id && sh.status === "open");
        if (!row) throw new HttpError(409, "Kas ini sudah ditutup atau tidak ditemukan.");
        Object.assign(row, { status: "closed", closedBy: 1, closedAt: iso, countedCash: input.countedCash, note: input.note });
        return row;
      });
    }
    case "GET expenses":
      return run(false, (d) => [...d.expenses].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 100));
    case "POST expenses": {
      const input = z.object({ amount: z.number().int().min(1), note: z.string().trim().min(1).max(120), category: z.string().trim().min(1).max(40) }).parse(body);
      return run(true, (d) => {
        const row: Expense = { id: ++d.seq.expense, shiftId: d.shifts.find((sh) => sh.status === "open")?.id ?? null, amount: input.amount, note: input.note, category: input.category, createdAt: iso };
        d.expenses.push(row);
        return row;
      });
    }
    case "GET stock": {
      return run(false, (d) => {
        const names = new Map(d.stockItems.map((i) => [i.id, i]));
        const overview: StockOverview = {
          items: d.stockItems.filter((i) => i.active).map(({ id, name, unit, qty, minQty }) => ({ id, name, unit, qty, minQty, low: qty <= minQty })),
          recipes: d.recipes.filter((r) => names.has(r.stockItemId)).map((r) => ({ id: r.id, productId: r.productId, stockItemId: r.stockItemId, stockName: names.get(r.stockItemId)!.name, unit: names.get(r.stockItemId)!.unit, qtyPer: r.qtyPer })),
        };
        return overview;
      });
    }
    case "POST stock": {
      const input = z.object({ name: z.string().trim().min(1).max(60), unit: z.string().trim().min(1).max(20), qty: z.number().int().min(0), minQty: z.number().int().min(0) }).parse(body);
      return run(true, (d) => {
        const row: StoredStockItem = { ...input, id: ++d.seq.stock, active: true, low: input.qty <= input.minQty };
        d.stockItems.push(row);
        return row;
      });
    }
    case "PATCH stock/:id": {
      const input = z.object({ qty: z.number().int().min(0), minQty: z.number().int().min(0) }).parse(body);
      return run(true, (d) => {
        const row = d.stockItems.find((x) => x.id === id);
        if (!row) throw new HttpError(404, "Bahan tidak ditemukan.");
        Object.assign(row, input, { low: input.qty <= input.minQty });
        return row;
      });
    }
    case "DELETE stock/:id":
      return run(true, (d) => {
        const row = d.stockItems.find((x) => x.id === id);
        if (row) row.active = false;
        return { ok: true };
      });
    // Pesanan online tetap lewat server (proxy ke Google Apps Script), penjualannya dicatat di sini.
    case "GET online":
      return remote(url);
    case "POST online": {
      const res = await remote<{ ok: boolean; order: OnlineOrder }>(url, "POST", body);
      await run(true, (d) => {
        if (d.orders.some((o) => o.ref === `online:${res.order.idOrder}`)) return;
        const v = onlineToOrder(res.order, d.products.filter((p) => p.active), iso);
        d.orders.push({ ...v, id: ++d.seq.order, cleared: false });
        deductLocal(d, v.items);
      });
      return res;
    }
  }
  throw new HttpError(404, "Fitur tidak ditemukan.");
}

async function handleRecipe(_u: URL, method: string, body: unknown) {
  const iso = new Date().toISOString();
  if (method === "POST") {
    const input = z.object({ productId: z.number().int().positive(), stockItemId: z.number().int().positive(), qtyPer: z.number().int().min(1) }).parse(body);
    return run(true, (d) => {
      const item = d.stockItems.find((x) => x.id === input.stockItemId);
      if (!item) throw new HttpError(404, "Bahan tidak ditemukan.");
      const existing = d.recipes.find((r) => r.productId === input.productId && r.stockItemId === input.stockItemId);
      if (existing) existing.qtyPer = input.qtyPer;
      else d.recipes.push({ ...input, id: ++d.seq.recipe });
      return { ...input, stockName: item.name, unit: item.unit };
    });
  }
  if (method === "DELETE") {
    const { productId, stockItemId } = body as { productId: number; stockItemId: number };
    return run(true, (d) => {
      d.recipes = d.recipes.filter((r) => !(r.productId === productId && r.stockItemId === stockItemId));
      return { ok: true };
    });
  }
  void iso;
  throw new HttpError(405, "Metode tidak didukung.");
}

export async function localApi(url: string, method: string, body: unknown) {
  try {
    return await handle(url, method, body);
  } catch (e) {
    if (e instanceof z.ZodError) throw new Error(zodMessage(e));
    throw e;
  }
}

export async function localCsv(days: number) {
  const from = startOfDayWib(days - 1);
  return run(false, (d) => toCsv(ordersSince(d, from)));
}

/* ---------- Cadangan ---------- */

const backupShape = z.object({
  app: z.literal("bianglala-kasir"),
  data: z.object({
    v: z.literal(1),
    settings: settingsBody,
    products: z.array(z.object({ id: z.number(), name: z.string(), price: z.number(), category: z.string(), active: z.boolean() }).passthrough()),
    orders: z.array(z.object({ id: z.number(), ref: z.string(), items: z.array(z.unknown()), total: z.number(), status: z.string(), createdAt: z.string() }).passthrough()),
    consignments: z.array(z.object({ id: z.number(), shop: z.string(), qty: z.number(), price: z.number(), status: z.string() }).passthrough()),
    shifts: z.array(z.object({ id: z.number(), status: z.string(), openedAt: z.string() }).passthrough()).default([]),
    expenses: z.array(z.object({ id: z.number(), amount: z.number(), note: z.string(), createdAt: z.string() }).passthrough()).default([]),
    stockItems: z.array(z.object({ id: z.number(), name: z.string(), qty: z.number() }).passthrough()).default([]),
    recipes: z.array(z.object({ id: z.number(), productId: z.number(), stockItemId: z.number(), qtyPer: z.number() }).passthrough()).default([]),
    seq: z.object({ product: z.number(), order: z.number(), consignment: z.number() }).passthrough(),
  }),
});

export async function exportBackup() {
  const data = await run(false, (d) => d);
  return JSON.stringify({ app: "bianglala-kasir", exportedAt: new Date().toISOString(), data });
}

export async function importBackup(raw: string) {
  let parsed: z.infer<typeof backupShape>;
  try {
    parsed = backupShape.parse(JSON.parse(raw));
  } catch {
    throw new Error("File ini bukan cadangan Kasir Bianglala yang valid.");
  }
  await run(true, (d) => {
    Object.assign(d, parsed.data as unknown as LocalData);
    d.shifts ??= [];
    d.expenses ??= [];
    d.stockItems ??= [];
    d.recipes ??= [];
  });
}

/* ---------- PIN lokal (mode perangkat) ---------- */

const PIN_KEY = "pin";
async function pinRecord(): Promise<{ salt: string; hash: string } | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, "readonly").objectStore(STORE).get(PIN_KEY);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function pinDigest(salt: string, pin: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${pin}`));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function storePin(salt: string, hash: string) {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const t = db.transaction(STORE, "readwrite");
    t.objectStore(STORE).put({ salt, hash }, PIN_KEY);
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
}
export async function localPinVerify(pin: string) {
  const record = await pinRecord();
  if (!record) {
    // PIN awal mode perangkat. Simpan hashnya agar bisa diubah dari tab Toko.
    await storePin("bianglala", await pinDigest("bianglala", "1234"));
    return pin === "1234";
  }
  return (await pinDigest(record.salt, pin)) === record.hash;
}
export async function localPinChange(current: string, next: string) {
  if (!(await localPinVerify(current))) throw new Error("PIN lama salah.");
  if (current === next) throw new Error("PIN baru harus berbeda dari PIN lama.");
  const salt = crypto.randomUUID();
  await storePin(salt, await pinDigest(salt, next));
}

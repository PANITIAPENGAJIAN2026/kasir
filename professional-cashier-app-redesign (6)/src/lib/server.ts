import { asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { productRecipes, products, settings, stockItems } from "@/db/schema";
import { seedUsers } from "./auth";
import { requireSession } from "./auth";
import { DEFAULT_PRODUCTS, DEFAULT_SETTINGS, HttpError } from "./logic";
import { zodMessage } from "./schemas";
import type { OnlineOrder } from "./types";

export { HttpError };

/** Membungkus route handler: hasil menjadi JSON, galat menjadi pesan yang bisa ditampilkan. */
export function route<A extends unknown[]>(fn: (...args: A) => Promise<unknown>) {
  return async (...args: A): Promise<Response> => {
    try {
      // Penulisan data hanya untuk sesi yang sudah masuk. Pembacaan (GET) tetap terbuka
      // agar halaman bisa dimuat sebelum login; mode tanpa database tidak dipaksa login.
      const req = args[0] as Request | undefined;
      if (req && req.method !== "GET" && !new URL(req.url).pathname.startsWith("/api/auth")) requireSession(req);
      const result = await fn(...args);
      return result instanceof Response ? result : Response.json(result);
    } catch (e) {
      if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
      if (e instanceof z.ZodError) return Response.json({ error: zodMessage(e) }, { status: 400 });
      if (e instanceof SyntaxError)
        return Response.json({ error: "Data belum lengkap atau tidak valid." }, { status: 400 });
      console.error(e);
      return Response.json({ error: "Terjadi gangguan di server. Coba lagi." }, { status: 500 });
    }
  };
}

export type IdContext = { params: Promise<{ id: string }> };
export async function readId(ctx: IdContext) {
  return z.coerce.number().int().positive().max(2147483647).parse((await ctx.params).id);
}

/** Baris settings menjadi penanda bahwa data awal sudah dibuat. */
async function ensureSeed() {
  await db.transaction(async (tx) => {
    const created = await tx
      .insert(settings)
      .values({ id: 1, ...DEFAULT_SETTINGS })
      .onConflictDoNothing()
      .returning();
    if (created.length) await tx.insert(products).values(DEFAULT_PRODUCTS);
    await seedUsers();
  });
}

export async function getSettings() {
  let [row] = await db.select().from(settings).where(eq(settings.id, 1));
  if (!row) {
    await ensureSeed();
    [row] = await db.select().from(settings).where(eq(settings.id, 1));
  }
  // Pengguna awal dibuat sekali, walau pengaturan sudah ada dari versi lama.
  await seedUsers();
  return { name: row.name, address: row.address, phone: row.phone, footer: row.footer, qrisImage: row.qrisImage };
}

export async function getProducts() {
  const rows = await db.select().from(products).where(eq(products.active, true)).orderBy(asc(products.id));
  return rows.map(({ id, name, price, category, image }) => ({ id, name, price, category, image }));
}

const ONLINE_URL =
  process.env.PO_APPS_SCRIPT_URL ??
  "https://script.google.com/macros/s/AKfycbxnew7EK3bgCrkBrLe6gPLShIdeTs1F4LCQZNfP5X7eCJo-oStJO4OppaQp58Bg7tG0/exec";

export async function callOnline(query: string) {
  try {
    const res = await fetch(`${ONLINE_URL}?${query}`, { cache: "no-store", signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } catch (e) {
    console.error("Apps Script:", e);
    throw new HttpError(502, "Layanan pesanan online tidak merespons. Coba muat ulang.");
  }
}

export async function listOnline(): Promise<OnlineOrder[]> {
  const text = await callOnline("action=list");
  try {
    const json = JSON.parse(text);
    if (json.status === "ok") return json.data ?? [];
  } catch {}
  throw new HttpError(502, "Layanan pesanan online memberi jawaban yang tidak dikenali.");
}

/** Mengurangi stok bahan sesuai resep. Stok tidak boleh di bawah 0. */
export async function deductForItems(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  items: { productId: number | null; qty: number }[],
) {
  const ids = [...new Set(items.filter((i) => i.productId).map((i) => i.productId as number))];
  if (!ids.length) return;
  const recipes = await tx.select().from(productRecipes).where(inArray(productRecipes.productId, ids));
  for (const r of recipes) {
    const qty = items.filter((i) => i.productId === r.productId).reduce((a, i) => a + i.qty, 0);
    if (!qty) continue;
    await tx
      .update(stockItems)
      .set({ qty: sql`greatest(0, ${stockItems.qty} - ${qty * r.qtyPer})` })
      .where(eq(stockItems.id, r.stockItemId));
  }
}

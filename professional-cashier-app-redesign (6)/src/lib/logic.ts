// Aturan bisnis bersama. Dipakai server (PostgreSQL) dan mode perangkat (IndexedDB),
// sehingga hasil hitungan kedua mode selalu sama.
import { dateTime, orderLabel } from "./format";
import type { OrderAction, OrderInput } from "./schemas";
import type { OnlineOrder, OrderItem, Settings } from "./types";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const DEFAULT_SETTINGS: Settings = {
  name: "BIANGLALA SNACK",
  address: "Pelemwulung, Pulorejo, Purwodadi",
  phone: "0877-3322-3313",
  footer: "Terima Kasih!",
  qrisImage: null,
};

export const DEFAULT_PRODUCTS = [
  { name: "Popcorn Cup 18 oz", price: 5000, category: "Popcorn", image: "/images/popcorn.jpg" },
  { name: "Arum Manis Cup 18 oz", price: 5000, category: "Arum Manis", image: "/images/arum-manis.jpg" },
  { name: "Paket Arum Manis (10 Cup)", price: 45000, category: "Paket", image: "/images/paket-arum-manis.jpg" },
];

type When = string | Date;
type CatalogItem = { id: number; name: string; price: number };

export type OrderRow = {
  id: number;
  channel: string;
  queueNo: number | null;
  customer: string;
  note: string;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  total: number;
  payment: string | null;
  received: number | null;
  status: string;
  createdAt: When;
  paidAt: When | null;
};

const ms = (w: When) => new Date(w).getTime();
const STALE = "Status transaksi sudah berubah. Data diperbarui.";

/** Menghitung pesanan kasir dari harga di katalog. Harga dari browser tidak dipercaya. */
export function priceOrder<W extends When>(
  input: OrderInput,
  catalog: (CatalogItem & { active: boolean })[],
  queueNo: number | null,
  now: W,
) {
  if (!input.pay && !input.queue) throw new HttpError(400, "Pilih pembayaran terlebih dahulu.");
  const items: OrderItem[] = input.items.map(({ productId, qty }) => {
    const p = catalog.find((f) => f.id === productId && f.active);
    if (!p) throw new HttpError(409, "Ada menu yang sudah dihapus. Periksa lagi keranjangnya.");
    return { productId, name: p.name, price: p.price, qty };
  });
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  if (subtotal > 2_000_000_000) throw new HttpError(400, "Nilai transaksi terlalu besar.");
  if (input.discount > subtotal) throw new HttpError(400, "Diskon melebihi nilai belanja.");
  const total = subtotal - input.discount;
  if (input.pay?.method === "Cash" && input.pay.received < total)
    throw new HttpError(400, "Uang yang diterima masih kurang.");
  return {
    ref: input.ref,
    channel: "kasir",
    queueNo,
    customer: input.customer || "Umum",
    note: input.note,
    items,
    subtotal,
    discount: input.discount,
    total,
    payment: input.pay?.method ?? null,
    received: input.pay ? (input.pay.method === "Cash" ? input.pay.received : total) : null,
    status: input.queue ? ("ANTRI" as const) : ("SELESAI" as const),
    paidAt: input.pay ? now : null,
  };
}

export function orderTransition<W extends When>(
  order: { total: number; status: string; paidAt: When | null },
  action: OrderAction,
  now: W,
) {
  if (action.action === "pay") {
    if (order.paidAt || order.status === "BATAL") throw new HttpError(409, STALE);
    if (action.method === "Cash" && action.received < order.total)
      throw new HttpError(400, "Uang yang diterima masih kurang.");
    return {
      payment: action.method,
      received: action.method === "Cash" ? action.received : order.total,
      paidAt: now,
    };
  }
  if (action.action === "done") {
    if (order.status !== "ANTRI" || !order.paidAt) throw new HttpError(409, STALE);
    return { status: "SELESAI" as const };
  }
  if (order.status === "BATAL") throw new HttpError(409, STALE);
  return { status: "BATAL" as const };
}

export function consignmentTransition<W extends When>(
  c: { qty: number; status: string },
  input: { returned: number; settle: boolean },
  now: W,
) {
  if (c.status !== "AKTIF" || input.returned > c.qty)
    throw new HttpError(409, "Titipan sudah lunas atau jumlah retur melebihi titipan.");
  return input.settle
    ? { returned: input.returned, status: "LUNAS" as const, settledAt: now }
    : { returned: input.returned };
}

/** "Popcorn (2x), Arum Manis (1x)" menjadi daftar item, harga diambil dari katalog bila namanya cocok. */
export function parseItems(text: unknown, catalog: CatalogItem[]): OrderItem[] {
  return String(text ?? "")
    .split(/(?<=\(\d+x\)),\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^(.*)\s\((\d+)x\)$/);
      const name = (m?.[1] ?? line).trim().slice(0, 100);
      const p = catalog.find((x) => x.name === name);
      return { productId: p?.id ?? null, name, price: p?.price ?? 0, qty: Math.max(1, Number(m?.[2] ?? 1)) };
    });
}

export function onlineToOrder<W extends When>(o: OnlineOrder, catalog: CatalogItem[], now: W) {
  const total = Math.max(0, Math.round(Number(o.total) || 0));
  return {
    ref: `online:${o.idOrder}`,
    channel: "online",
    queueNo: null,
    customer: String(o.nama || "Pelanggan online").slice(0, 80),
    note: `${o.idOrder} · ${o.pengambilan ?? ""}`.slice(0, 300),
    items: parseItems(o.pesanan, catalog),
    subtotal: total,
    discount: 0,
    total,
    payment: o.pembayaran === "QRIS" ? "QRIS" : "Cash",
    received: total,
    status: "SELESAI" as const,
    createdAt: now,
    paidAt: now,
  };
}

/** `list` berisi transaksi yang dibuat atau dibayar sejak `from`, urut terbaru. */
export function buildReport<T extends OrderRow>(
  list: T[],
  settled: { qty: number; returned: number; price: number }[],
  days: number,
  from: Date,
) {
  const start = from.getTime();
  const sales = list.filter((o) => o.status !== "BATAL" && o.paidAt && ms(o.paidAt) >= start);
  const payments = new Map<string, number>([
    ["Cash", 0],
    ["QRIS", 0],
    ["E-Wallet", 0],
  ]);
  const top = new Map<string, number>();
  const series =
    days === 1
      ? Array.from({ length: 24 }, (_, h) => ({ label: String(h).padStart(2, "0"), total: 0 }))
      : Array.from({ length: days }, (_, d) => ({
          label: new Date(start + d * 86400_000).toLocaleDateString("id-ID", {
            timeZone: "Asia/Jakarta",
            day: "numeric",
            month: "short",
          }),
          total: 0,
        }));

  for (const o of sales) {
    const method = o.payment ?? "Cash";
    payments.set(method, (payments.get(method) ?? 0) + o.total);
    for (const i of o.items) top.set(i.name, (top.get(i.name) ?? 0) + i.qty);
    const at = ms(o.paidAt!);
    const slot = days === 1 ? new Date(at + 7 * 3600_000).getUTCHours() : Math.floor((at - start) / 86400_000);
    if (series[slot]) series[slot].total += o.total;
  }

  return {
    revenue: sales.reduce((s, o) => s + o.total, 0),
    count: sales.length,
    settled: settled.reduce((s, c) => s + (c.qty - c.returned) * c.price, 0),
    payments: [...payments].map(([name, total]) => ({ name, total })),
    series,
    top: [...top]
      .map(([name, qty]) => ({ name, qty }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 6),
    orders: list.slice(0, 100),
  };
}

const csvCell = (v: string | number) => {
  const s = String(v);
  // Cegah teks pelanggan dibaca sebagai rumus oleh Excel.
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

export function toCsv(list: OrderRow[]) {
  const head = ["No", "Waktu", "Kanal", "Pelanggan", "Pesanan", "Subtotal", "Diskon", "Total", "Pembayaran", "Status", "Catatan"];
  const rows = list.map((o) => [
    orderLabel(o),
    dateTime(o.createdAt),
    o.channel,
    o.customer,
    o.items.map((i) => `${i.name} x${i.qty}`).join("; "),
    o.subtotal,
    o.discount,
    o.total,
    o.payment ?? "",
    o.status === "BATAL" ? "BATAL" : o.paidAt ? "LUNAS" : "BELUM BAYAR",
    o.note,
  ]);
  return "\uFEFF" + [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
}

/** Ringkasan kas untuk satu shift: penjualan tunai, non-tunai, pengeluaran, dan uang yang seharusnya ada di laci. */
export function shiftCash(
  shift: { openingCash: number; openedAt: string | Date; closedAt: string | Date | null },
  orders: { payment: string | null; total: number; status: string; paidAt: string | Date | null }[],
  expenses: { amount: number }[],
  now: Date,
) {
  const from = new Date(shift.openedAt).getTime();
  const to = shift.closedAt ? new Date(shift.closedAt).getTime() : now.getTime();
  const paid = orders.filter((o) => o.status !== "BATAL" && o.paidAt && new Date(o.paidAt).getTime() >= from && new Date(o.paidAt).getTime() <= to);
  const cashSales = paid.filter((o) => o.payment === "Cash").reduce((a, o) => a + o.total, 0);
  const otherSales = paid.filter((o) => o.payment !== "Cash").reduce((a, o) => a + o.total, 0);
  const expensesTotal = expenses.reduce((a, e) => a + e.amount, 0);
  return {
    cashSales,
    otherSales,
    totalSales: cashSales + otherSales,
    expensesTotal,
    expectedCash: shift.openingCash + cashSales - expensesTotal,
  };
}

import type { Order } from "./types";

const TZ = "Asia/Jakarta";

export const num = (n: number) => Number(n || 0).toLocaleString("id-ID");
export const rp = (n: number) => `Rp ${num(n)}`;

function fmt(value: string | Date, options: Intl.DateTimeFormatOptions) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : new Intl.DateTimeFormat("id-ID", { timeZone: TZ, ...options }).format(d);
}

export const time = (v: string | Date) => fmt(v, { hour: "2-digit", minute: "2-digit" });
export const date = (v: string | Date) => fmt(v, { day: "numeric", month: "short", year: "numeric" });
export const dateTime = (v: string | Date) =>
  fmt(v, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export const queueLabel = (n: number) => `A-${String(n).padStart(2, "0")}`;
export const orderLabel = (o: Pick<Order, "id" | "queueNo">) =>
  o.queueNo ? queueLabel(o.queueNo) : `#${String(o.id).padStart(5, "0")}`;

/** Nomor WhatsApp format internasional, atau null bila tidak valid. */
export function waNumber(raw: unknown) {
  const digits = String(raw ?? "").replace(/\D/g, "");
  const full = digits.startsWith("0") ? `62${digits.slice(1)}` : digits.startsWith("8") ? `62${digits}` : digits;
  return full.length >= 10 ? full : null;
}

/** Awal hari WIB, `daysAgo` hari yang lalu. */
export function startOfDayWib(daysAgo = 0) {
  const offset = 7 * 3600_000;
  const day = 86400_000;
  return new Date(Math.floor((Date.now() + offset) / day) * day - offset - daysAgo * day);
}

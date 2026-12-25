import { z } from "zod";
import { db, hasDatabase } from "@/db";
import { orders } from "@/db/schema";
import { onlineToOrder } from "@/lib/logic";
import { callOnline, deductForItems, getProducts, HttpError, listOnline, route } from "@/lib/server";

export const dynamic = "force-dynamic";

export const GET = route(listOnline);

/**
 * Tandai selesai di Google Sheet. Bila database terhubung, sekalian dicatat sebagai penjualan.
 * Di mode perangkat, browser yang mencatat penjualannya dari `order` yang dikembalikan.
 */
export const POST = route(async (req: Request) => {
  const { id } = z.object({ id: z.string().min(1).max(60) }).parse(await req.json());
  let order = (await listOnline()).find((o) => o.idOrder === id);
  if (!order) throw new HttpError(404, "Pesanan online tidak ditemukan.");

  if (order.status === "BARU") {
    await callOnline(`action=done&id=${encodeURIComponent(id)}`);
    order = (await listOnline()).find((o) => o.idOrder === id) ?? order;
    if (order.status === "BARU") throw new HttpError(502, "Status belum berubah di Google Sheet. Coba lagi.");
  }

  if (hasDatabase()) {
    const [inserted] = await db
      .insert(orders)
      .values(onlineToOrder(order, await getProducts(), new Date()))
      .onConflictDoNothing()
      .returning();
    if (inserted) await deductForItems(db as never, inserted.items);
  }
  return { ok: true, order };
});

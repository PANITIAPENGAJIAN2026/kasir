import { and, desc, eq, gte, inArray, isNotNull, max, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { orders, products } from "@/db/schema";
import { startOfDayWib } from "@/lib/format";
import { requireRole } from "@/lib/auth";
import { priceOrder } from "@/lib/logic";
import { orderBody } from "@/lib/schemas";
import { deductForItems, route } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Antrean: semua yang masih menunggu, ditambah yang selesai hari ini dan belum dibersihkan. */
export const GET = route(async () =>
  db
    .select()
    .from(orders)
    .where(
      and(
        isNotNull(orders.queueNo),
        ne(orders.status, "BATAL"),
        eq(orders.cleared, false),
        or(eq(orders.status, "ANTRI"), gte(orders.createdAt, startOfDayWib())),
      ),
    )
    .orderBy(desc(orders.createdAt)),
);

export const POST = route(async (req: Request) => {
  const input = orderBody.parse(await req.json());

  return db.transaction(async (tx) => {
    // Satu penulisan pesanan pada satu waktu, supaya nomor antrean tidak kembar.
    await tx.execute(sql`select pg_advisory_xact_lock(7101)`);
    const [existing] = await tx.select().from(orders).where(eq(orders.ref, input.ref));
    if (existing) return existing;

    const catalog = await tx
      .select()
      .from(products)
      .where(inArray(products.id, input.items.map((i) => i.productId)));

    let queueNo: number | null = null;
    if (input.queue) {
      const [last] = await tx
        .select({ n: max(orders.queueNo) })
        .from(orders)
        .where(gte(orders.createdAt, startOfDayWib()));
      queueNo = (last.n ?? 0) + 1;
    }

    const [row] = await tx.insert(orders).values(priceOrder(input, catalog, queueNo, new Date())).returning();
    if (row.paidAt) await deductForItems(tx, row.items);
    return row;
  });
});

/** "Bersihkan selesai": pesanan selesai hilang dari layar antrean, penjualannya tetap di laporan. */
export const DELETE = route(async (req: Request) => {
  requireRole(req, "owner");
  await db
    .update(orders)
    .set({ cleared: true })
    .where(and(eq(orders.status, "SELESAI"), isNotNull(orders.queueNo)));
  return { ok: true };
});

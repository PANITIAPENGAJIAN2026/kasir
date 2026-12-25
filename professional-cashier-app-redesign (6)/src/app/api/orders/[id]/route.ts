import { eq } from "drizzle-orm";
import { db } from "@/db";
import { orders } from "@/db/schema";
import { orderTransition } from "@/lib/logic";
import { orderAction } from "@/lib/schemas";
import { deductForItems, HttpError, type IdContext, readId, route } from "@/lib/server";

export const PATCH = route(async (req: Request, ctx: IdContext) => {
  const id = await readId(ctx);
  const action = orderAction.parse(await req.json());
  return db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.id, id)).for("update");
    if (!order) throw new HttpError(404, "Transaksi tidak ditemukan.");
    const [row] = await tx
      .update(orders)
      .set(orderTransition(order, action, new Date()))
      .where(eq(orders.id, id))
      .returning();
    if (action.action === "pay") await deductForItems(tx, order.items);
    return row;
  });
});

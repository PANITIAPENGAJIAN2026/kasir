import { desc, eq, gte, lte } from "drizzle-orm";
import { db } from "@/db";
import { expenses, orders, shifts } from "@/db/schema";
import { requireRole, requireSession } from "@/lib/auth";
import { shiftCash } from "@/lib/logic";
import { shiftOpenBody } from "@/lib/schemas";
import { HttpError, route } from "@/lib/server";

export const dynamic = "force-dynamic";

async function compute(shift: typeof shifts.$inferSelect) {
  const [allOrders, allExpenses] = await Promise.all([
    db.select().from(orders).where(gte(orders.paidAt, shift.openedAt)),
    db.select().from(expenses).where(eq(expenses.shiftId, shift.id)),
  ]);
  const end = shift.closedAt ?? new Date();
  const sums = shiftCash(shift, allOrders, allExpenses, end);
  return {
    ...shift,
    ...sums,
    difference: shift.countedCash === null ? null : shift.countedCash - sums.expectedCash,
  };
}

export const GET = route(async () => {
  const all = await db.select().from(shifts).orderBy(desc(shifts.openedAt)).limit(30);
  const computed = await Promise.all(all.map(compute));
  return { current: computed.find((s) => s.status === "open") ?? null, history: computed };
});

export const POST = route(async (req: Request) => {
  const me = requireSession(req);
  const input = shiftOpenBody.parse(await req.json());
  return db.transaction(async (tx) => {
    const [open] = await tx.select().from(shifts).where(eq(shifts.status, "open"));
    if (open) throw new HttpError(409, "Kas masih dibuka. Tutup kas yang sedang berjalan dulu.");
    const [row] = await tx
      .insert(shifts)
      .values({ openedBy: me.id, openingCash: input.openingCash, note: input.note })
      .returning();
    return row;
  });
});

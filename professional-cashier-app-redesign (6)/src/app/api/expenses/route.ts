import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { expenses, shifts } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { expenseBody } from "@/lib/schemas";
import { route } from "@/lib/server";

export const dynamic = "force-dynamic";

export const GET = route(async () =>
  db.select().from(expenses).orderBy(desc(expenses.createdAt)).limit(100),
);

export const POST = route(async (req: Request) => {
  const me = requireSession(req);
  const input = expenseBody.parse(await req.json());
  const [open] = await db.select().from(shifts).where(eq(shifts.status, "open"));
  const [row] = await db.insert(expenses).values({ ...input, shiftId: open?.id ?? null, createdBy: me.id }).returning();
  return row;
});

import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { shifts } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { shiftCloseBody } from "@/lib/schemas";
import { HttpError, type IdContext, readId, route } from "@/lib/server";

export const dynamic = "force-dynamic";

export const POST = route(async (req: Request, ctx: IdContext) => {
  const me = requireRole(req, "owner");
  const id = await readId(ctx);
  const input = shiftCloseBody.parse(await req.json());
  const [row] = await db
    .update(shifts)
    .set({ status: "closed", closedBy: me.id, closedAt: new Date(), countedCash: input.countedCash, note: input.note })
    .where(and(eq(shifts.id, id), eq(shifts.status, "open")))
    .returning();
  if (!row) throw new HttpError(409, "Kas ini sudah ditutup atau tidak ditemukan.");
  return row;
});

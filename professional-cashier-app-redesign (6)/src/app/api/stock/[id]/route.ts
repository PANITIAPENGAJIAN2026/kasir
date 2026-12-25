import { eq } from "drizzle-orm";
import { db } from "@/db";
import { stockItems } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { stockAdjustBody } from "@/lib/schemas";
import { HttpError, type IdContext, readId, route } from "@/lib/server";

export const dynamic = "force-dynamic";

export const PATCH = route(async (req: Request, ctx: IdContext) => {
  requireRole(req, "owner");
  const input = stockAdjustBody.parse(await req.json());
  const [row] = await db
    .update(stockItems)
    .set(input)
    .where(eq(stockItems.id, await readId(ctx)))
    .returning();
  if (!row) throw new HttpError(404, "Bahan tidak ditemukan.");
  return { ...row, low: row.qty <= row.minQty };
});

export const DELETE = route(async (_req: Request, ctx: IdContext) => {
  requireRole(_req, "owner");
  await db.update(stockItems).set({ active: false }).where(eq(stockItems.id, await readId(ctx)));
  return { ok: true };
});

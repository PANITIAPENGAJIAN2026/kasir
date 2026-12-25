import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { products } from "@/db/schema";
import { productBody } from "@/lib/schemas";
import { requireRole } from "@/lib/auth";
import { HttpError, type IdContext, readId, route } from "@/lib/server";

export const PATCH = route(async (req: Request, ctx: IdContext) => {
  requireRole(req, "owner");
  const id = await readId(ctx);
  const [row] = await db
    .update(products)
    .set(productBody.parse(await req.json()))
    .where(and(eq(products.id, id), eq(products.active, true)))
    .returning();
  if (!row) throw new HttpError(404, "Menu tidak ditemukan.");
  return row;
});

export const DELETE = route(async (req: Request, ctx: IdContext) => {
  requireRole(req, "owner");
  await db.update(products).set({ active: false }).where(eq(products.id, await readId(ctx)));
  return { ok: true };
});

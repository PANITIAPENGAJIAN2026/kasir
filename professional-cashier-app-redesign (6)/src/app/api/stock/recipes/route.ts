import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { productRecipes, stockItems } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { recipeBody } from "@/lib/schemas";
import { HttpError, route } from "@/lib/server";

export const dynamic = "force-dynamic";

export const POST = route(async (req: Request) => {
  requireRole(req, "owner");
  const { productId, stockItemId, qtyPer } = recipeBody
    .extend({ productId: recipeBody.shape.stockItemId })
    .parse(await req.json());
  const [item] = await db.select().from(stockItems).where(eq(stockItems.id, stockItemId));
  if (!item) throw new HttpError(404, "Bahan tidak ditemukan.");
  const [row] = await db
    .insert(productRecipes)
    .values({ productId, stockItemId, qtyPer })
    .onConflictDoUpdate({
      target: [productRecipes.productId, productRecipes.stockItemId],
      set: { qtyPer },
    })
    .returning();
  return { ...row, stockName: item.name, unit: item.unit };
});

export const DELETE = route(async (req: Request) => {
  requireRole(req, "owner");
  const { productId, stockItemId } = await req.json();
  if (!Number.isInteger(productId) || !Number.isInteger(stockItemId)) throw new HttpError(400, "Data tidak valid.");
  await db
    .delete(productRecipes)
    .where(and(eq(productRecipes.productId, productId), eq(productRecipes.stockItemId, stockItemId)));
  return { ok: true };
});

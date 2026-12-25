import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { productRecipes, stockItems } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { stockBody } from "@/lib/schemas";
import { route } from "@/lib/server";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const [items, recipes] = await Promise.all([
    db.select().from(stockItems).where(eq(stockItems.active, true)).orderBy(asc(stockItems.id)),
    db.select().from(productRecipes).orderBy(asc(productRecipes.productId)),
  ]);
  const names = new Map(items.map((i) => [i.id, i]));
  return {
    items: items.map(({ id, name, unit, qty, minQty }) => ({ id, name, unit, qty, minQty, low: qty <= minQty })),
    recipes: recipes
      .filter((r) => names.has(r.stockItemId))
      .map((r) => ({
        id: r.id,
        productId: r.productId,
        stockItemId: r.stockItemId,
        stockName: names.get(r.stockItemId)!.name,
        unit: names.get(r.stockItemId)!.unit,
        qtyPer: r.qtyPer,
      })),
  };
});

export const POST = route(async (req: Request) => {
  requireRole(req, "owner");
  const [row] = await db.insert(stockItems).values(stockBody.parse(await req.json())).returning();
  return { ...row, low: row.qty <= row.minQty };
});

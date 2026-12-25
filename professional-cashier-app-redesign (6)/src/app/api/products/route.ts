import { db } from "@/db";
import { products } from "@/db/schema";
import { productBody } from "@/lib/schemas";
import { requireRole } from "@/lib/auth";
import { getProducts, route } from "@/lib/server";

export const dynamic = "force-dynamic";

export const GET = route(getProducts);

export const POST = route(async (req: Request) => {
  requireRole(req, "owner");
  const [row] = await db.insert(products).values(productBody.parse(await req.json())).returning();
  return row;
});

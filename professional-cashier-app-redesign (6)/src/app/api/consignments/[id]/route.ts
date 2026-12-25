import { eq } from "drizzle-orm";
import { db } from "@/db";
import { consignments } from "@/db/schema";
import { consignmentTransition } from "@/lib/logic";
import { consignmentPatch } from "@/lib/schemas";
import { HttpError, type IdContext, readId, route } from "@/lib/server";

export const PATCH = route(async (req: Request, ctx: IdContext) => {
  const id = await readId(ctx);
  const input = consignmentPatch.parse(await req.json());
  return db.transaction(async (tx) => {
    const [c] = await tx.select().from(consignments).where(eq(consignments.id, id)).for("update");
    if (!c) throw new HttpError(404, "Titipan tidak ditemukan.");
    const [row] = await tx
      .update(consignments)
      .set(consignmentTransition(c, input, new Date()))
      .where(eq(consignments.id, id))
      .returning();
    return row;
  });
});

export const DELETE = route(async (_req: Request, ctx: IdContext) => {
  await db.delete(consignments).where(eq(consignments.id, await readId(ctx)));
  return { ok: true };
});

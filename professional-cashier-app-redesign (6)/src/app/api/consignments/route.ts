import { asc, desc } from "drizzle-orm";
import { db } from "@/db";
import { consignments } from "@/db/schema";
import { consignmentBody } from "@/lib/schemas";
import { route } from "@/lib/server";

export const dynamic = "force-dynamic";

export const GET = route(async () =>
  db.select().from(consignments).orderBy(asc(consignments.status), desc(consignments.createdAt)).limit(300),
);

export const POST = route(async (req: Request) => {
  const [row] = await db.insert(consignments).values(consignmentBody.parse(await req.json())).returning();
  return row;
});

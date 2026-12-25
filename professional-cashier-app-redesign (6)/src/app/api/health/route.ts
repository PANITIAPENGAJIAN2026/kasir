import { sql } from "drizzle-orm";
import { db, hasDatabase } from "@/db";

export const dynamic = "force-dynamic";

export async function GET() {
  // Tanpa DATABASE_URL aplikasi tetap jalan dengan data di perangkat.
  if (!hasDatabase()) return Response.json({ ok: true, mode: "local" });
  try {
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, mode: "server" });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}

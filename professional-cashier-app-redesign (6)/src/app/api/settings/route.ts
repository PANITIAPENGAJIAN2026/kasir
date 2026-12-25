import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { settingsBody } from "@/lib/schemas";
import { requireRole } from "@/lib/auth";
import { getSettings, route } from "@/lib/server";

export const dynamic = "force-dynamic";

export const GET = route(getSettings);

export const PUT = route(async (req: Request) => {
  requireRole(req, "owner");
  await db.update(settings).set(settingsBody.parse(await req.json())).where(eq(settings.id, 1));
  return getSettings();
});

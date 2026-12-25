import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { hashPin, requireSession, verifyPin } from "@/lib/auth";
import { HttpError } from "@/lib/logic";
import { pinBody } from "@/lib/schemas";
import { route } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Mengubah PIN pengguna yang sedang masuk. */
export const POST = route(async (req: Request) => {
  const me = requireSession(req);
  const { current, next } = pinBody.parse(await req.json());
  if (current === next) throw new HttpError(400, "PIN baru harus berbeda dari PIN lama.");
  const [user] = await db.select().from(users).where(eq(users.id, me.id));
  if (!user || !verifyPin(current, user.pinHash)) throw new HttpError(401, "PIN lama salah.");
  await db.update(users).set({ pinHash: hashPin(next) }).where(eq(users.id, me.id));
  return { ok: true };
});

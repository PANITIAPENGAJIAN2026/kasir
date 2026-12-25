import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, SESSION_COOKIE, verifyPin } from "@/lib/auth";
import { HttpError } from "@/lib/logic";
import { loginBody } from "@/lib/schemas";
import { route } from "@/lib/server";

export const dynamic = "force-dynamic";

export const POST = route(async (req: Request) => {
  const { pin } = loginBody.parse(await req.json());
  const all = await db.select().from(users);
  const user = all.find((u) => verifyPin(pin, u.pinHash));
  if (!user) throw new HttpError(401, "PIN salah. Coba lagi.");

  const res = Response.json({ id: user.id, name: user.name, role: user.role });
  res.headers.set(
    "Set-Cookie",
    `${SESSION_COOKIE}=${createSession({ id: user.id, name: user.name, role: user.role as "owner" | "cashier" })}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${12 * 3600}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`,
  );
  return res;
});

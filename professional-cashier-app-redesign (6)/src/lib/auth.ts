import { randomBytes, scryptSync, timingSafeEqual, createHmac } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, hasDatabase } from "@/db";
import { users } from "@/db/schema";
import { HttpError } from "./logic";

export type SessionUser = { id: number; name: string; role: "owner" | "cashier" };

export const SESSION_COOKIE = "kasir_session";
const MAX_AGE_SECONDS = 12 * 3600; // 12 jam
const secret = () => process.env.SESSION_SECRET || "bianglala-dev-secret-ganti-di-hosting";

export function hashPin(pin: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(pin, salt, 64).toString("hex")}`;
}

export function verifyPin(pin: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(pin, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

function sign(payload: string) {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export function createSession(user: SessionUser) {
  const body = `${user.id}:${user.role}:${Date.now() + MAX_AGE_SECONDS * 1000}`;
  return `${Buffer.from(body).toString("base64url")}.${sign(body)}`;
}

export function parseSession(token: string | undefined): SessionUser | null {
  if (!token) return null;
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return null;
  let body: string;
  try {
    body = Buffer.from(encoded, "base64url").toString();
  } catch {
    return null;
  }
  const expected = sign(body);
  if (signature.length !== expected.length) return null;
  try {
    if (!timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  } catch {
    return null;
  }
  const [id, role, expires] = body.split(":");
  if (!id || (role !== "owner" && role !== "cashier") || Number(expires) < Date.now()) return null;
  return { id: Number(id), name: "", role };
}

export function sessionFromRequest(req: Request): SessionUser | null {
  const cookie = req.headers.get("cookie") ?? "";
  const token = cookie.match(/(?:^|;\s*)kasir_session=([^;]+)/)?.[1];
  return parseSession(token ? decodeURIComponent(token) : undefined);
}

/** Mode tanpa database tidak bisa memeriksa pengguna, jadi tidak ada sesi yang dipaksa. */
export function requireSession(req: Request): SessionUser {
  if (!hasDatabase()) return { id: 1, name: "Pemilik", role: "owner" };
  const user = sessionFromRequest(req);
  if (!user) throw new HttpError(401, "Sesi berakhir. Masukkan PIN untuk melanjutkan.");
  return user;
}

export function requireRole(req: Request, role: "owner") {
  const user = requireSession(req);
  if (user.role !== role) throw new HttpError(403, "Hanya pemilik yang boleh melakukan ini.");
  return user;
}

export async function userById(id: number) {
  const [row] = await db.select().from(users).where(eq(users.id, id));
  return row ? { id: row.id, name: row.name, role: row.role as SessionUser["role"] } : null;
}

/** Pengguna awal: pemilik 1234, kasir 0000. Ubah segera dari tab Toko. */
export async function seedUsers() {
  const existing = await db.select({ id: users.id }).from(users);
  if (existing.length) return;
  await db.insert(users).values([
    { name: "Pemilik", role: "owner", pinHash: hashPin("1234") },
    { name: "Kasir", role: "cashier", pinHash: hashPin("0000") },
  ]);
}

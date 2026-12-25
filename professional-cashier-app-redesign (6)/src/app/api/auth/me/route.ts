import { sessionFromRequest, userById } from "@/lib/auth";
import { HttpError } from "@/lib/logic";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return Response.json({ error: "Belum masuk." }, { status: 401 });
  const user = await userById(session.id);
  if (!user) return Response.json({ error: "Pengguna tidak ditemukan." }, { status: 401 });
  return Response.json(user);
}

import { and, desc, eq, gte, or } from "drizzle-orm";
import { db } from "@/db";
import { consignments, orders } from "@/db/schema";
import { startOfDayWib } from "@/lib/format";
import { buildReport, toCsv } from "@/lib/logic";
import { route } from "@/lib/server";

export const dynamic = "force-dynamic";

export const GET = route(async (req: Request) => {
  const params = new URL(req.url).searchParams;
  const days = [1, 7, 30].includes(Number(params.get("days"))) ? Number(params.get("days")) : 1;
  const from = startOfDayWib(days - 1);

  const list = await db
    .select()
    .from(orders)
    .where(or(gte(orders.createdAt, from), gte(orders.paidAt, from)))
    .orderBy(desc(orders.createdAt));

  if (params.get("format") === "csv")
    return new Response(toCsv(list), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="laporan-${days}-hari.csv"`,
      },
    });

  const settled = await db
    .select()
    .from(consignments)
    .where(and(eq(consignments.status, "LUNAS"), gte(consignments.settledAt, from)));
  return buildReport(list, settled, days, from);
});

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser, isAdmin } from "@/lib/api-auth";
import { buildReportSummary, todayVN } from "@/lib/report-summary";

export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 60_000;
const CACHE_MAX = 50;
const cache = new Map<string, { data: unknown; expires: number }>();

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RANGE_DAYS = 731;

export async function GET(req: Request) {
  const guard = requireUser(req, isAdmin);
  if (guard instanceof Response) return guard;

  const q = new URL(req.url).searchParams;
  const today = todayVN();
  const from = q.get("from") || `${today.slice(0, 7)}-01`;
  const to = q.get("to") || today;
  if (!YMD.test(from) || !YMD.test(to) || isNaN(Date.parse(from)) || isNaN(Date.parse(to)))
    return NextResponse.json({ error: "Ngày không hợp lệ (YYYY-MM-DD)" }, { status: 400 });
  if (from > to)
    return NextResponse.json({ error: "Ngày bắt đầu phải trước ngày kết thúc" }, { status: 400 });
  if ((Date.parse(to) - Date.parse(from)) / 86_400_000 > MAX_RANGE_DAYS)
    return NextResponse.json({ error: "Khoảng thời gian tối đa 2 năm" }, { status: 400 });

  const dept = Number(q.get("dept"));
  const departmentId = Number.isInteger(dept) && dept > 0 ? dept : null;
  const b = q.get("brand");
  const brand = b === "TBD" || b === "TMP" ? b : null;

  const key = `${from}|${to}|${departmentId ?? ""}|${brand ?? ""}`;
  const force = q.get("refresh") === "1";
  const hit = cache.get(key);
  if (!force && hit && hit.expires > Date.now())
    return NextResponse.json(hit.data, { headers: { "X-Cache": "HIT" } });

  try {
    const data = await buildReportSummary(prisma, { from, to, departmentId, brand });
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
    cache.set(key, { data, expires: Date.now() + CACHE_TTL_MS });
    return NextResponse.json(data, { headers: { "X-Cache": "MISS" } });
  } catch (error) {
    console.error("Error building report summary:", error);
    return NextResponse.json({ error: "Không thể tổng hợp báo cáo" }, { status: 500 });
  }
}

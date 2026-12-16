// Admin global: ngày nghỉ lễ (không gửi cảnh báo chấm công)
//   GET ?year=2026           → danh sách
//   POST { from, to?, name } → thêm 1 ngày hoặc cả khoảng ngày (vd Tết)
//   DELETE ?id=1             → xóa
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import dayjs from "dayjs";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireGlobalAdmin } from "@/lib/api-auth";
import { dbDate, parseDateKey, vnNow } from "@/lib/attendance-alert";

export async function GET(req: NextRequest) {
  const user = await requireGlobalAdmin(req);
  if (user instanceof Response) return user;
  const year = Number(req.nextUrl.searchParams.get("year")) || vnNow().year();
  const rows = await prisma.holiday.findMany({
    where: { date: { gte: dbDate(`${year}-01-01`), lte: dbDate(`${year}-12-31`) } },
    orderBy: { date: "asc" },
  });
  return NextResponse.json({
    holidays: rows.map((r) => ({
      id: r.id,
      date: dayjs(r.date).toISOString().slice(0, 10),
      name: r.name,
    })),
  });
}

export async function POST(req: Request) {
  const user = await requireGlobalAdmin(req);
  if (user instanceof Response) return user;
  const body = (await req.json().catch(() => ({}))) as { from?: unknown; to?: unknown; name?: unknown };
  const from = parseDateKey(body.from);
  const to = body.to ? parseDateKey(body.to) : from;
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 200) : "";
  if (!from || !to || to < from)
    return NextResponse.json({ error: "Ngày không hợp lệ" }, { status: 400 });
  if (!name) return NextResponse.json({ error: "Vui lòng nhập tên ngày lễ" }, { status: 400 });

  const keys: string[] = [];
  for (let d = dayjs(from); d.format("YYYY-MM-DD") <= to; d = d.add(1, "day")) {
    keys.push(d.format("YYYY-MM-DD"));
    if (keys.length > 31)
      return NextResponse.json({ error: "Mỗi lần thêm tối đa 31 ngày" }, { status: 400 });
  }
  const r = await prisma.holiday.createMany({
    data: keys.map((k) => ({ date: dbDate(k), name, createdById: user.id })),
    skipDuplicates: true,
  });
  return NextResponse.json({
    message:
      r.count === keys.length
        ? `Đã thêm ${r.count} ngày lễ`
        : `Đã thêm ${r.count} ngày (${keys.length - r.count} ngày đã có sẵn)`,
  });
}

export async function DELETE(req: NextRequest) {
  const user = await requireGlobalAdmin(req);
  if (user instanceof Response) return user;
  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0)
    return NextResponse.json({ error: "Thiếu id" }, { status: 400 });
  await prisma.holiday.deleteMany({ where: { id } });
  return NextResponse.json({ message: "Đã xóa ngày lễ" });
}

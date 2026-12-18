// DS đi trễ / không chấm công theo ngày.
// Quyền: Admin global (tất cả), người được Admin global cấp (bảng AttendanceViewer). Admin thường phải được cấp.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import dayjs from "dayjs";
import { getApiUser } from "@/lib/api-auth";
import { getAttendanceScope } from "@/lib/attendance-viewer";
import { parseDateKey, vnTodayKey } from "@/lib/attendance-alert";
import { MAX_RANGE_DAYS, computeLateAttendance } from "@/lib/late-attendance";
import type { BrandType } from "../../../../../generated/prisma";

export async function GET(req: NextRequest) {
  const user = getApiUser(req);
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập" }, { status: 401 });

  const scope = await getAttendanceScope(user.id);
  if (!scope)
    return NextResponse.json(
      { error: "Bạn chưa được cấp quyền xem danh sách đi trễ / không chấm công" },
      { status: 403 },
    );

  const sp = req.nextUrl.searchParams;
  const today = vnTodayKey();
  const from = parseDateKey(sp.get("from")) ?? today;
  const to = parseDateKey(sp.get("to")) ?? from;
  if (from > to)
    return NextResponse.json({ error: "Ngày bắt đầu phải trước ngày kết thúc" }, { status: 400 });
  if (dayjs(to).diff(dayjs(from), "day") + 1 > MAX_RANGE_DAYS)
    return NextResponse.json(
      { error: `Chỉ xem tối đa ${MAX_RANGE_DAYS} ngày mỗi lần` },
      { status: 400 },
    );

  // Người chỉ được xem 1 chi nhánh: luôn khóa theo chi nhánh đó
  const asked = sp.get("brand");
  const brand: BrandType | null =
    scope.brand ?? (asked === "TBD" || asked === "TMP" ? asked : null);
  const departmentId = Number(sp.get("departmentId")) || null;

  try {
    const result = await computeLateAttendance({
      from,
      to,
      brand,
      departmentId,
      q: sp.get("q"),
    });
    return NextResponse.json({ ...result, scopeBrand: scope.brand });
  } catch (e) {
    console.error("❌ late-attendance:", e);
    return NextResponse.json({ error: "Không tải được danh sách" }, { status: 500 });
  }
}

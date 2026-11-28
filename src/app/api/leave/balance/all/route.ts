// HR quản lý số ngày phép năm của nhân viên
// GET  /api/leave/balance/all?year=2026  → danh sách NV + phép năm + thống kê theo loại
// PUT  /api/leave/balance/all            → { year, items: [{ employeeId, annualDays, note? }] }
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth-server";
import { getLeaveSummaries } from "@/lib/leave-balance";

async function requireAdmin() {
  const user = await getAuthUser();
  if (!user) {
    return {
      error: NextResponse.json(
        { error: "Phiên đăng nhập hết hạn hoặc không hợp lệ" },
        { status: 401 },
      ),
    };
  }
  if (user.role !== "ADMIN") {
    return {
      error: NextResponse.json(
        { error: "Bạn không có quyền quản lý phép năm" },
        { status: 403 },
      ),
    };
  }
  return { user };
}

export async function GET(req: NextRequest) {
  const { error } = await requireAdmin();
  if (error) return error;

  const url = new URL(req.url);
  const year = Number(url.searchParams.get("year")) || new Date().getFullYear();

  try {
    const employees = await prisma.employee.findMany({
      where: { isActive: true },
      select: {
        id: true,
        employeeCode: true,
        name: true,
        workInfo: {
          select: {
            department: { select: { id: true, name: true } },
            position: { select: { name: true } },
          },
        },
        leaveBalances: { where: { year }, select: { note: true } },
      },
      orderBy: { employeeCode: "asc" },
    });

    const summaries = await getLeaveSummaries(
      employees.map((e) => e.id),
      year,
    );

    const data = employees.map((e) => ({
      employeeId: e.id,
      employeeCode: e.employeeCode,
      name: e.name,
      departmentId: e.workInfo?.department?.id ?? null,
      departmentName: e.workInfo?.department?.name ?? "",
      positionName: e.workInfo?.position?.name ?? "",
      note: e.leaveBalances[0]?.note ?? "",
      ...summaries.get(e.id)!,
    }));

    return NextResponse.json({ year, data });
  } catch (err) {
    console.error("Leave balance list error:", err);
    return NextResponse.json({ error: "Lỗi server" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const { user, error } = await requireAdmin();
  if (error) return error;

  try {
    const body = await req.json();
    const year = Number(body?.year);
    const items: { employeeId: number; annualDays: number; note?: string }[] =
      Array.isArray(body?.items) ? body.items : [];

    if (!year || year < 2000 || year > 2100) {
      return NextResponse.json({ error: "Năm không hợp lệ" }, { status: 400 });
    }
    if (items.length === 0) {
      return NextResponse.json({ error: "Không có dữ liệu" }, { status: 400 });
    }
    for (const it of items) {
      const v = Number(it.annualDays);
      if (!Number.isFinite(v) || v < 0 || v > 365 || (v * 2) % 1 !== 0) {
        return NextResponse.json(
          { error: "Số ngày phép phải từ 0–365, bước 0.5 ngày" },
          { status: 400 },
        );
      }
    }

    await prisma.$transaction(
      items.map((it) =>
        prisma.leaveBalance.upsert({
          where: {
            employeeId_year: { employeeId: Number(it.employeeId), year },
          },
          create: {
            employeeId: Number(it.employeeId),
            year,
            annualDays: Number(it.annualDays),
            note: it.note ?? null,
            updatedBy: Number(user!.id),
          },
          update: {
            annualDays: Number(it.annualDays),
            ...(it.note !== undefined ? { note: it.note } : {}),
            updatedBy: Number(user!.id),
          },
        }),
      ),
    );

    return NextResponse.json({ message: `Đã cập nhật ${items.length} nhân viên` });
  } catch (err) {
    console.error("Leave balance update error:", err);
    return NextResponse.json({ error: "Lỗi server" }, { status: 500 });
  }
}

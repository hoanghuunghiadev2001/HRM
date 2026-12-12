// Admin chọn nhân viên được cập nhật đơn phép cho mọi người (theo chi nhánh / tất cả)
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth-server";
import type { BrandType } from "../../../../../generated/prisma";
import { isGlobalAdminId } from "@/lib/api-auth";

const BRANDS = ["TBD", "TMP"];

export async function GET() {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!(await isGlobalAdminId(user.id)))
    return NextResponse.json({ error: "Chỉ Admin global mới được xem phân quyền" }, { status: 403 });

  const rows = await prisma.leaveEditor.findMany({
    include: {
      employee: {
        select: {
          name: true,
          employeeCode: true,
          brand: true,
          workInfo: {
            select: {
              department: { select: { name: true } },
              position: { select: { name: true } },
            },
          },
        },
      },
      grantedBy: { select: { name: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({
    editors: rows.map((r) => ({
      employeeId: r.employeeId,
      brand: r.brand,
      name: r.employee.name,
      employeeCode: r.employee.employeeCode,
      employeeBrand: r.employee.brand,
      department: r.employee.workInfo?.department?.name ?? null,
      position: r.employee.workInfo?.position?.name ?? null,
      grantedBy: r.grantedBy.name,
      createdAt: r.createdAt,
    })),
  });
}

// PUT { editors: [{ employeeId, brand: "TBD" | "TMP" | null }] } — ghi đè danh sách
export async function PUT(req: Request) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!(await isGlobalAdminId(user.id)))
    return NextResponse.json(
      { error: "Chỉ Admin global mới được phân quyền" },
      { status: 403 },
    );

  const body = (await req.json().catch(() => ({}))) as { editors?: unknown };
  if (!Array.isArray(body.editors))
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });

  const wanted = new Map<number, BrandType | null>();
  for (const e of body.editors as { employeeId?: unknown; brand?: unknown }[]) {
    const id = Number(e?.employeeId);
    if (!Number.isInteger(id) || id <= 0) continue;
    const brand =
      typeof e.brand === "string" && BRANDS.includes(e.brand)
        ? (e.brand as BrandType)
        : null;
    wanted.set(id, brand);
  }

  const existing = await prisma.leaveEditor.findMany({
    select: { employeeId: true, brand: true },
  });
  const have = new Map(existing.map((e) => [e.employeeId, e.brand]));
  const toRemove = [...have.keys()].filter((id) => !wanted.has(id));
  const toAdd = [...wanted.entries()].filter(([id]) => !have.has(id));
  const toChange = [...wanted.entries()].filter(
    ([id, b]) => have.has(id) && have.get(id) !== b,
  );

  await prisma.$transaction([
    prisma.leaveEditor.deleteMany({ where: { employeeId: { in: toRemove } } }),
    prisma.leaveEditor.createMany({
      data: toAdd.map(([employeeId, brand]) => ({
        employeeId,
        brand,
        grantedById: user.id,
      })),
      skipDuplicates: true,
    }),
    ...toChange.map(([employeeId, brand]) =>
      prisma.leaveEditor.update({ where: { employeeId }, data: { brand } }),
    ),
  ]);

  return NextResponse.json({
    message: `Đã lưu danh sách người cập nhật phép (${wanted.size} người)`,
  });
}

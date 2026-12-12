import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { prisma } from "@/lib/prisma";
import { isGlobalAdminId } from "@/lib/api-auth";

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key";

function getUser(req: NextRequest) {
  try {
    const token = req.cookies.get("token-hrm")?.value;
    if (!token) return null;
    return jwt.verify(token, JWT_SECRET) as { id: number; role: string };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// GET /api/accountants          — Admin: danh sách kế toán
// GET /api/accountants?me=1     — ai cũng gọi được: mình có phải kế toán không
// ---------------------------------------------------------------------------
export async function GET(req: NextRequest) {
  const user = getUser(req);
  if (!user)
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  if (req.nextUrl.searchParams.get("me")) {
    const row = await prisma.accountant
      .findUnique({ where: { employeeId: user.id }, select: { id: true } })
      .catch(() => null);
    return NextResponse.json({ isAccountant: !!row });
  }

  if (!(await isGlobalAdminId(user.id)))
    return NextResponse.json({ error: "Chỉ Admin global mới được xem phân quyền" }, { status: 403 });

  const rows = await prisma.accountant.findMany({
    include: {
      employee: {
        select: {
          id: true,
          name: true,
          employeeCode: true,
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
    accountants: rows.map((r) => ({
      employeeId: r.employeeId,
      name: r.employee.name,
      employeeCode: r.employee.employeeCode,
      department: r.employee.workInfo?.department?.name ?? null,
      position: r.employee.workInfo?.position?.name ?? null,
      grantedBy: r.grantedBy.name,
      createdAt: r.createdAt,
    })),
  });
}

// ---------------------------------------------------------------------------
// PUT /api/accountants  { employeeIds: number[] } — Admin ghi đè danh sách
// ---------------------------------------------------------------------------
export async function PUT(req: NextRequest) {
  const user = getUser(req);
  if (!user)
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!(await isGlobalAdminId(user.id)))
    return NextResponse.json(
      { error: "Chỉ Admin global mới được phân quyền" },
      { status: 403 },
    );

  const body = (await req.json().catch(() => ({}))) as { employeeIds?: unknown };
  if (!Array.isArray(body.employeeIds))
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  const ids = [
    ...new Set(
      body.employeeIds.map(Number).filter((n) => Number.isInteger(n) && n > 0),
    ),
  ];

  const existing = await prisma.accountant.findMany({
    select: { employeeId: true },
  });
  const have = new Set(existing.map((e) => e.employeeId));
  const toAdd = ids.filter((id) => !have.has(id));
  const toRemove = [...have].filter((id) => !ids.includes(id));

  await prisma.$transaction([
    prisma.accountant.deleteMany({ where: { employeeId: { in: toRemove } } }),
    prisma.accountant.createMany({
      data: toAdd.map((employeeId) => ({ employeeId, grantedById: user.id })),
      skipDuplicates: true,
    }),
  ]);

  return NextResponse.json({
    message: `Đã lưu danh sách kế toán (${ids.length} người)`,
  });
}

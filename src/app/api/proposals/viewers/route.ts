// Admin chọn ai được xem TẤT CẢ đề xuất (theo chi nhánh / tất cả)
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth-server";
import { getProposalViewScope } from "@/lib/proposal-access";
import type { BrandType } from "../../../../../generated/prisma";
import { isGlobalAdminId } from "@/lib/api-auth";

const BRANDS = ["TBD", "TMP"];

// GET ?me=1 — phạm vi của mình; GET — Admin: danh sách
export async function GET(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  if (req.nextUrl.searchParams.get("me")) {
    const scope = await getProposalViewScope(user.id);
    return NextResponse.json({ canViewAll: !!scope, brand: scope?.brand ?? null });
  }
  if (!(await isGlobalAdminId(user.id)))
    return NextResponse.json({ error: "Chỉ Admin global mới được xem phân quyền" }, { status: 403 });

  const rows = await prisma.proposalViewer.findMany({
    include: {
      employee: {
        select: {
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
    viewers: rows.map((r) => ({
      employeeId: r.employeeId,
      brand: r.brand,
      name: r.employee.name,
      employeeCode: r.employee.employeeCode,
      department: r.employee.workInfo?.department?.name ?? null,
      position: r.employee.workInfo?.position?.name ?? null,
      grantedBy: r.grantedBy.name,
      createdAt: r.createdAt,
    })),
  });
}

// PUT { viewers: [{ employeeId, brand }] } — Admin ghi đè danh sách
export async function PUT(req: Request) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!(await isGlobalAdminId(user.id)))
    return NextResponse.json({ error: "Chỉ Admin global mới được phân quyền" }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as { viewers?: unknown };
  if (!Array.isArray(body.viewers))
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });

  const wanted = new Map<number, BrandType | null>();
  for (const e of body.viewers as { employeeId?: unknown; brand?: unknown }[]) {
    const id = Number(e?.employeeId);
    if (!Number.isInteger(id) || id <= 0) continue;
    wanted.set(id, typeof e.brand === "string" && BRANDS.includes(e.brand) ? (e.brand as BrandType) : null);
  }

  const existing = await prisma.proposalViewer.findMany({ select: { employeeId: true, brand: true } });
  const have = new Map(existing.map((e) => [e.employeeId, e.brand]));
  const toRemove = [...have.keys()].filter((id) => !wanted.has(id));
  const toAdd = [...wanted.entries()].filter(([id]) => !have.has(id));
  const toChange = [...wanted.entries()].filter(([id, b]) => have.has(id) && have.get(id) !== b);

  await prisma.$transaction([
    prisma.proposalViewer.deleteMany({ where: { employeeId: { in: toRemove } } }),
    prisma.proposalViewer.createMany({
      data: toAdd.map(([employeeId, brand]) => ({ employeeId, brand, grantedById: user.id })),
      skipDuplicates: true,
    }),
    ...toChange.map(([employeeId, brand]) =>
      prisma.proposalViewer.update({ where: { employeeId }, data: { brand } }),
    ),
  ]);
  return NextResponse.json({ message: `Đã lưu danh sách người xem tất cả đề xuất (${wanted.size} người)` });
}

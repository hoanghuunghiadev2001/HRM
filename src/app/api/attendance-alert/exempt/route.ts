// Admin global: nhân viên được miễn cảnh báo "không có chấm công vào"
//   GET                                   → danh sách
//   PUT { exempts: [{ employeeId, note }] } → ghi đè danh sách
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireGlobalAdmin } from "@/lib/api-auth";

export async function GET(req: Request) {
  const user = await requireGlobalAdmin(req);
  if (user instanceof Response) return user;
  const rows = await prisma.attendanceAlertExempt.findMany({
    include: {
      employee: {
        select: {
          name: true,
          employeeCode: true,
          isActive: true,
          workInfo: {
            select: { department: { select: { name: true } }, position: { select: { name: true } } },
          },
        },
      },
      grantedBy: { select: { name: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json({
    exempts: rows.map((r) => ({
      employeeId: r.employeeId,
      note: r.note,
      name: r.employee.name,
      employeeCode: r.employee.employeeCode,
      isActive: r.employee.isActive,
      department: r.employee.workInfo?.department?.name ?? null,
      position: r.employee.workInfo?.position?.name ?? null,
      grantedBy: r.grantedBy.name,
      createdAt: r.createdAt,
    })),
  });
}

export async function PUT(req: Request) {
  const user = await requireGlobalAdmin(req);
  if (user instanceof Response) return user;
  const body = (await req.json().catch(() => ({}))) as { exempts?: unknown };
  if (!Array.isArray(body.exempts))
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });

  const wanted = new Map<number, string | null>();
  for (const e of body.exempts as { employeeId?: unknown; note?: unknown }[]) {
    const id = Number(e?.employeeId);
    if (!Number.isInteger(id) || id <= 0) continue;
    const note = typeof e.note === "string" ? e.note.trim().slice(0, 255) : "";
    wanted.set(id, note || null);
  }
  const valid = await prisma.employee.findMany({
    where: { id: { in: [...wanted.keys()] } },
    select: { id: true },
  });
  const validIds = new Set(valid.map((v) => v.id));

  const existing = await prisma.attendanceAlertExempt.findMany({
    select: { employeeId: true, note: true },
  });
  const have = new Map(existing.map((e) => [e.employeeId, e.note]));
  const toRemove = [...have.keys()].filter((id) => !wanted.has(id));
  const toAdd = [...wanted.entries()].filter(([id]) => !have.has(id) && validIds.has(id));
  const toChange = [...wanted.entries()].filter(([id, n]) => have.has(id) && have.get(id) !== n);

  await prisma.$transaction([
    prisma.attendanceAlertExempt.deleteMany({ where: { employeeId: { in: toRemove } } }),
    prisma.attendanceAlertExempt.createMany({
      data: toAdd.map(([employeeId, note]) => ({ employeeId, note, grantedById: user.id })),
      skipDuplicates: true,
    }),
    ...toChange.map(([employeeId, note]) =>
      prisma.attendanceAlertExempt.update({ where: { employeeId }, data: { note } }),
    ),
  ]);
  return NextResponse.json({
    message: `Đã lưu danh sách miễn cảnh báo (${have.size - toRemove.length + toAdd.length} người)`,
  });
}

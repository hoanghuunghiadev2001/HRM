import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { prisma } from "@/lib/prisma";
import { isGlobalAdminId } from "@/lib/api-auth";

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key";

function getDecoded(req: NextRequest) {
  try {
    const token = req.cookies.get("token-hrm")?.value;
    if (!token) return null;
    return jwt.verify(token, JWT_SECRET) as { id: number; role: string };
  } catch {
    return null;
  }
}

const empSelect = {
  id: true,
  employeeCode: true,
  name: true,
  role: true,
  workInfo: {
    select: {
      department: { select: { name: true } },
      position: { select: { name: true } },
    },
  },
} as const;

type Emp = {
  id: number;
  employeeCode: string;
  name: string;
  role: string;
  workInfo: {
    department: { name: string } | null;
    position: { name: string } | null;
  } | null;
};

const flat = (e: Emp) => ({
  id: e.id,
  employeeCode: e.employeeCode,
  name: e.name,
  role: e.role,
  department: e.workInfo?.department?.name ?? null,
  position: e.workInfo?.position?.name ?? null,
});

// ---------------------------------------------------------------------------
// GET /api/leave/view-permissions — Admin: toàn bộ quyền, nhóm theo người xem
// ---------------------------------------------------------------------------
export async function GET(req: NextRequest) {
  const decoded = getDecoded(req);
  if (!decoded)
    return NextResponse.json({ message: "Chưa xác thực" }, { status: 401 });
  if (!(await isGlobalAdminId(decoded.id)))
    return NextResponse.json({ message: "Không có quyền" }, { status: 403 });

  const perms = await prisma.leaveViewPermission.findMany({
    include: {
      viewer: { select: empSelect },
      target: { select: empSelect },
      department: { select: { id: true, name: true } },
      grantedBy: { select: { id: true, name: true } },
    },
    orderBy: [{ viewerId: "asc" }, { createdAt: "desc" }],
  });

  const grouped = new Map<
    number,
    {
      viewer: ReturnType<typeof flat>;
      departments: { permissionId: number; id: number; name: string }[];
      employees: (ReturnType<typeof flat> & { permissionId: number })[];
    }
  >();
  for (const p of perms) {
    let g = grouped.get(p.viewerId);
    if (!g) {
      g = { viewer: flat(p.viewer), departments: [], employees: [] };
      grouped.set(p.viewerId, g);
    }
    if (p.department)
      g.departments.push({ permissionId: p.id, ...p.department });
    if (p.target) g.employees.push({ permissionId: p.id, ...flat(p.target) });
  }

  return NextResponse.json({ viewers: [...grouped.values()] });
}

// ---------------------------------------------------------------------------
// PUT /api/leave/view-permissions
// Body: { viewerId, departmentIds: number[], targetIds: number[] }
// Ghi đè toàn bộ quyền xem của 1 người (danh sách rỗng = bỏ hết quyền)
// ---------------------------------------------------------------------------
export async function PUT(req: NextRequest) {
  const decoded = getDecoded(req);
  if (!decoded)
    return NextResponse.json({ message: "Chưa xác thực" }, { status: 401 });
  if (!(await isGlobalAdminId(decoded.id)))
    return NextResponse.json(
      { message: "Chỉ Admin global mới được phân quyền" },
      { status: 403 },
    );

  const body = (await req.json().catch(() => ({}))) as {
    viewerId?: number;
    departmentIds?: number[];
    targetIds?: number[];
  };
  const viewerId = Number(body.viewerId);
  const toIds = (a: unknown) =>
    Array.isArray(a)
      ? [...new Set(a.map(Number).filter((n) => Number.isInteger(n) && n > 0))]
      : [];
  const departmentIds = toIds(body.departmentIds);
  const targetIds = toIds(body.targetIds).filter((id) => id !== viewerId);

  if (!Number.isInteger(viewerId) || viewerId <= 0)
    return NextResponse.json(
      { message: "Thiếu người được cấp quyền" },
      { status: 400 },
    );

  const viewer = await prisma.employee.findUnique({
    where: { id: viewerId },
    select: { id: true, name: true },
  });
  if (!viewer)
    return NextResponse.json(
      { message: "Không tìm thấy nhân viên" },
      { status: 404 },
    );

  await prisma.$transaction([
    prisma.leaveViewPermission.deleteMany({ where: { viewerId } }),
    prisma.leaveViewPermission.createMany({
      data: [
        ...departmentIds.map((departmentId) => ({
          viewerId,
          departmentId,
          grantedById: decoded.id,
        })),
        ...targetIds.map((targetId) => ({
          viewerId,
          targetId,
          grantedById: decoded.id,
        })),
      ],
    }),
  ]);

  return NextResponse.json({
    message:
      departmentIds.length + targetIds.length === 0
        ? `Đã bỏ toàn bộ quyền xem của ${viewer.name}`
        : `Đã lưu quyền xem cho ${viewer.name}: ${departmentIds.length} phòng ban, ${targetIds.length} nhân viên`,
  });
}

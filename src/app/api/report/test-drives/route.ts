// Thống kê xe lái thử: các lượt xe nội bộ dùng cho khách lái thử
// Chỉ ADMIN và người được Admin cấp quyền (bảng TestDriveViewer: 1 chi nhánh hoặc tất cả)
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { prisma } from "@/lib/prisma";
import { getTestDriveScope } from "@/lib/test-drive-viewer";
import { Prisma, ProposalStatus } from "../../../../../generated/prisma";

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key";
const DEFAULT_STATUSES: ProposalStatus[] = [
  ProposalStatus.approved,
  ProposalStatus.waiting_approval,
  ProposalStatus.pending_signatures,
];

export async function GET(req: NextRequest) {
  let user: { id: number; role: string };
  try {
    const token = req.cookies.get("token-hrm")?.value;
    if (!token) throw new Error();
    user = jwt.verify(token, JWT_SECRET) as typeof user;
  } catch {
    return NextResponse.json({ error: "Vui lòng đăng nhập" }, { status: 401 });
  }

  const scope = await getTestDriveScope(user.id, user.role);
  if (!scope)
    return NextResponse.json(
      { error: "Bạn chưa được cấp quyền xem thống kê xe lái thử" },
      { status: 403 },
    );

  const sp = req.nextUrl.searchParams;
  const day = (v: string | null, end = false) =>
    v && /^\d{4}-\d{2}-\d{2}$/.test(v)
      ? new Date(`${v}T${end ? "23:59:59.999" : "00:00:00"}+07:00`)
      : null;
  const now = new Date();
  const from =
    day(sp.get("from")) ??
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 7 * 3600e3);
  const to = day(sp.get("to"), true) ?? now;
  // Người chỉ được xem 1 chi nhánh: luôn khóa theo chi nhánh đó
  const brand = scope.brand ?? sp.get("brand");
  const vehicleId = Number(sp.get("vehicleId")) || null;
  const status = sp.get("status");
  const q = sp.get("q")?.trim();

  const proposalWhere: Prisma.ProposalWhereInput = {
    testDrive: true,
    status:
      status && (Object.values(ProposalStatus) as string[]).includes(status)
        ? (status as ProposalStatus)
        : { in: DEFAULT_STATUSES },
    ...(brand === "TBD" || brand === "TMP" ? { proposer: { brand } } : {}),
    ...(q
      ? {
          OR: [
            { proposer: { name: { contains: q } } },
            { proposer: { employeeCode: { contains: q } } },
          ],
        }
      : {}),
  };

  const rows = await prisma.proposalVehicleBooking.findMany({
    where: {
      startAt: { gte: from, lte: to },
      ...(vehicleId ? { vehicleId } : {}),
      proposal: proposalWhere,
    },
    include: {
      vehicle: { select: { id: true, name: true, plateNumber: true, code: true } },
      proposal: {
        select: {
          id: true,
          name: true,
          status: true,
          dropoffPlace: true,
          proposer: {
            select: {
              id: true,
              name: true,
              employeeCode: true,
              brand: true,
              workInfo: { select: { department: { select: { name: true } } } },
            },
          },
        },
      },
    },
    orderBy: { startAt: "desc" },
    take: 5000,
  });

  return NextResponse.json({
    from,
    to,
    scopeBrand: scope.brand,
    rows: rows.map((b) => ({
      bookingId: b.id,
      proposalId: b.proposal.id,
      title: b.proposal.name,
      status: b.proposal.status,
      startAt: b.startAt,
      endAt: b.endAt,
      hours: Math.round(((+b.endAt - +b.startAt) / 3600e3) * 10) / 10,
      vehicle: b.vehicle,
      place: b.proposal.dropoffPlace,
      proposer: {
        id: b.proposal.proposer.id,
        name: b.proposal.proposer.name,
        employeeCode: b.proposal.proposer.employeeCode,
        brand: b.proposal.proposer.brand,
        department: b.proposal.proposer.workInfo?.department?.name ?? null,
      },
    })),
  });
}

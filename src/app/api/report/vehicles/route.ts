import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";
import { Prisma, ProposalStatus } from "../../../../../generated/prisma";
// import { Prisma, ProposalStatus } from "@/generated/prisma";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const dateParam = searchParams.get("date"); // YYYY-MM-DD, optional
    const vehicleIdParam = searchParams.get("vehicleId"); // optional

    // Lấy token từ cookies (đúng chuẩn App Router)
    const token = (await cookies()).get("token-hrm")?.value;

    if (!token) {
      return NextResponse.json({ message: "Không có token" }, { status: 401 });
    }

    // Trạng thái luôn tính cả những đề xuất đang chờ ký/duyệt,
    // để tránh 2 người cùng giữ chỗ 1 khung giờ khi chưa duyệt xong.

    const statusFilter: Prisma.EnumProposalStatusFilter<"Proposal"> = {
      in: [
        ProposalStatus.pending_signatures,
        ProposalStatus.waiting_approval,
        ProposalStatus.approved,
      ],
    };

    const vehicleIdNum = vehicleIdParam ? Number(vehicleIdParam) : undefined;

    let dateRangeFilter: { startAt?: { lte: Date }; endAt: { gte: Date } };

    if (dateParam) {
      // ── Dùng cho trang BÁO CÁO: lọc đúng 1 ngày cụ thể ──────────────
      const baseDate = new Date(dateParam);

      const startOfDay = new Date(
        baseDate.getFullYear(),
        baseDate.getMonth(),
        baseDate.getDate(),
      );
      const endOfDay = new Date(
        baseDate.getFullYear(),
        baseDate.getMonth(),
        baseDate.getDate(),
        23,
        59,
        59,
        999,
      );

      // Lấy các lượt có khoảng [startAt, endAt] GIAO với ngày được chọn
      // (tránh bỏ sót ca đặt xe qua đêm, ví dụ 22h hôm trước -> 2h hôm sau).
      dateRangeFilter = {
        startAt: { lte: endOfDay },
        endAt: { gte: startOfDay },
      };
    } else {
      // ── Dùng cho FORM ĐỀ XUẤT: lấy toàn bộ lịch còn hiệu lực từ hiện tại ──
      dateRangeFilter = {
        endAt: { gte: new Date() },
      };
    }

    // 1) Lịch mới: mỗi dòng ProposalVehicleBooking = 1 xe trong 1 khung giờ
    // 2) Đề xuất cũ chưa có booking: dùng vehicleId/startAt/endAt của Proposal
    // → trả về cùng 1 dạng (mỗi phần tử = 1 lượt xe) để form & báo cáo dùng chung
    const [bookings, legacy] = await Promise.all([
      prisma.proposalVehicleBooking.findMany({
        where: {
          ...(vehicleIdNum ? { vehicleId: vehicleIdNum } : {}),
          ...dateRangeFilter,
          proposal: { status: statusFilter },
        },
        include: {
          vehicle: true,
          proposal: { include: { proposer: { select: { name: true } } } },
        },
      }),
      prisma.proposal.findMany({
        where: {
          status: statusFilter,
          vehicleId: vehicleIdNum ?? { not: null },
          vehicleBookings: { none: {} },
          ...dateRangeFilter,
        },
        include: {
          vehicle: true,
          proposer: { select: { name: true } },
        },
      }),
    ]);

    const proposals = [
      ...bookings.map((b) => ({
        ...b.proposal,
        bookingId: b.id,
        vehicleId: b.vehicleId,
        vehicle: b.vehicle,
        startAt: b.startAt,
        endAt: b.endAt,
      })),
      ...legacy.map((p) => ({ ...p, bookingId: null })),
    ].sort(
      (x, y) =>
        new Date(x.startAt!).getTime() - new Date(y.startAt!).getTime(),
    );

    const vehicles = await prisma.vehicle.findMany({
      orderBy: { name: "asc" },
    });

    return NextResponse.json({ vehicles, proposals });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "Không thể lấy dữ liệu báo cáo" },
      { status: 500 },
    );
  }
}

import { prisma } from "@/lib/prisma";
import { ProposalStatus } from "../../generated/prisma";

/** 1 xe trong 1 khung giờ của đề xuất xe nội bộ */
export interface BookingInput {
  vehicleId: number;
  startAt: Date;
  endAt: Date;
}

/** Trạng thái đề xuất đang giữ chỗ xe (chưa duyệt xong cũng tính) */
export const ACTIVE_BOOKING_STATUSES = [
  ProposalStatus.pending_signatures,
  ProposalStatus.waiting_approval,
  ProposalStatus.approved,
];

/**
 * Đọc danh sách lịch xe từ client (JSON [{vehicleId, startAt, endAt}]).
 * Trả về lỗi tiếng Việt nếu dữ liệu không hợp lệ.
 */
export function parseBookings(
  raw: unknown,
): { bookings: BookingInput[] } | { error: string } {
  let arr: unknown = raw;
  if (typeof raw === "string") {
    try {
      arr = JSON.parse(raw);
    } catch {
      return { error: "Dữ liệu lịch xe không hợp lệ" };
    }
  }
  if (!Array.isArray(arr) || arr.length === 0)
    return { error: "Chưa chọn xe và khung giờ" };
  if (arr.length > 200) return { error: "Quá nhiều lượt xe trong 1 đề xuất" };

  const bookings: BookingInput[] = [];
  for (const item of arr) {
    const vehicleId = Number((item as { vehicleId?: unknown })?.vehicleId);
    const startAt = new Date((item as { startAt?: string })?.startAt ?? "");
    const endAt = new Date((item as { endAt?: string })?.endAt ?? "");
    if (!Number.isInteger(vehicleId) || vehicleId <= 0)
      return { error: "Có khung giờ chưa chọn xe" };
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime()))
      return { error: "Có khung giờ chưa chọn thời gian" };
    if (startAt >= endAt)
      return { error: "Giờ kết thúc phải sau giờ bắt đầu" };
    bookings.push({ vehicleId, startAt, endAt });
  }

  // Cùng 1 xe bị chọn 2 khung giờ chồng nhau trong chính đề xuất này
  for (let i = 0; i < bookings.length; i++)
    for (let j = i + 1; j < bookings.length; j++) {
      const a = bookings[i];
      const b = bookings[j];
      if (a.vehicleId === b.vehicleId && a.startAt < b.endAt && b.startAt < a.endAt)
        return { error: "Một xe bị chọn ở 2 khung giờ chồng nhau" };
    }

  return { bookings };
}

/** Các trường cũ của Proposal (vehicleId/startAt/endAt) — giữ cho màn hình, email cũ */
export function legacyFields(bookings: BookingInput[]) {
  const sorted = [...bookings].sort(
    (a, b) => a.startAt.getTime() - b.startAt.getTime(),
  );
  return {
    vehicleId: sorted[0].vehicleId,
    startAt: sorted[0].startAt,
    endAt: new Date(Math.max(...bookings.map((b) => b.endAt.getTime()))),
  };
}

export interface BookingConflict {
  vehicleId: number;
  vehicleLabel: string;
  startAt: Date;
  endAt: Date;
  proposalId: number;
  proposerName: string | null;
}

/**
 * Tìm lịch đã có (đề xuất đang chờ / đã duyệt) trùng với các lượt xe muốn đặt.
 * Tính cả đề xuất cũ chỉ có vehicleId/startAt/endAt (chưa có bảng booking).
 */
export async function findBookingConflicts(
  bookings: BookingInput[],
  excludeProposalId?: number,
): Promise<BookingConflict[]> {
  if (!bookings.length) return [];
  const vehicleIds = [...new Set(bookings.map((b) => b.vehicleId))];
  const minStart = new Date(Math.min(...bookings.map((b) => b.startAt.getTime())));
  const maxEnd = new Date(Math.max(...bookings.map((b) => b.endAt.getTime())));
  const notSelf = excludeProposalId ? { not: excludeProposalId } : undefined;

  const [rows, legacy] = await Promise.all([
    prisma.proposalVehicleBooking.findMany({
      where: {
        vehicleId: { in: vehicleIds },
        startAt: { lt: maxEnd },
        endAt: { gt: minStart },
        proposalId: notSelf,
        proposal: { status: { in: ACTIVE_BOOKING_STATUSES } },
      },
      include: {
        vehicle: true,
        proposal: { select: { id: true, proposer: { select: { name: true } } } },
      },
    }),
    prisma.proposal.findMany({
      where: {
        id: notSelf,
        proposalType: "VEHICLE",
        status: { in: ACTIVE_BOOKING_STATUSES },
        vehicleId: { in: vehicleIds },
        startAt: { lt: maxEnd },
        endAt: { gt: minStart },
        vehicleBookings: { none: {} },
      },
      include: { vehicle: true, proposer: { select: { name: true } } },
    }),
  ]);

  const existing = [
    ...rows.map((r) => ({
      vehicleId: r.vehicleId,
      vehicle: r.vehicle,
      startAt: r.startAt,
      endAt: r.endAt,
      proposalId: r.proposalId,
      proposerName: r.proposal.proposer?.name ?? null,
    })),
    ...legacy.map((p) => ({
      vehicleId: p.vehicleId!,
      vehicle: p.vehicle,
      startAt: p.startAt!,
      endAt: p.endAt!,
      proposalId: p.id,
      proposerName: p.proposer?.name ?? null,
    })),
  ];

  const conflicts: BookingConflict[] = [];
  for (const b of bookings)
    for (const e of existing)
      if (e.vehicleId === b.vehicleId && e.startAt < b.endAt && b.startAt < e.endAt)
        conflicts.push({
          vehicleId: e.vehicleId,
          vehicleLabel: e.vehicle
            ? `${e.vehicle.plateNumber ?? e.vehicle.code} - ${e.vehicle.name}`
            : `Xe #${e.vehicleId}`,
          startAt: e.startAt,
          endAt: e.endAt,
          proposalId: e.proposalId,
          proposerName: e.proposerName,
        });
  return conflicts;
}

const fmt = (d: Date) =>
  d.toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

export function conflictMessage(c: BookingConflict[]) {
  const first = c[0];
  return `Trùng lịch xe ${first.vehicleLabel} (${fmt(first.startAt)} - ${fmt(first.endAt)}${
    first.proposerName ? `, ${first.proposerName}` : ""
  })${c.length > 1 ? ` và ${c.length - 1} lượt khác` : ""}. Vui lòng chọn lại.`;
}

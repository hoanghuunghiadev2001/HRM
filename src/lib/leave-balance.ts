// Server-only: tính số phép còn lại + thống kê nghỉ theo loại phép
import { prisma } from "@/lib/prisma";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import {
  ANNUAL_LEAVE_TYPE,
  LEAVE_TYPES,
  LeaveSummary,
  hoursToDays,
  roundDays,
} from "./leave-shared";

dayjs.extend(utc);
dayjs.extend(timezone);

export const TZ = "Asia/Ho_Chi_Minh";

type RequestLike = {
  employeeId: number;
  status: string;
  leaveType: string;
  startDate: Date;
  totalHours: number | null;
  days?: { date: Date; leaveType: string; hours: number }[];
};

export interface LeaveEntry {
  date: string; // YYYY-MM-DD (giờ VN)
  leaveType: string;
  hours: number;
}

/** Cột @db.Date trả về 00:00 UTC → lấy ngày theo UTC */
export const dbDateKey = (d: Date) => dayjs.utc(d).format("YYYY-MM-DD");

/** "YYYY-MM-DD" → Date để lưu vào cột @db.Date */
export const toDbDate = (key: string) => new Date(`${key}T00:00:00.000Z`);

/**
 * Tách 1 đơn thành từng ngày nghỉ.
 * Đơn cũ (chưa có bảng ngày) → coi như 1 mục theo ngày bắt đầu.
 */
export function expandLeave(req: RequestLike): LeaveEntry[] {
  if (req.days && req.days.length > 0) {
    return req.days.map((d) => ({
      date: dbDateKey(d.date),
      leaveType: d.leaveType,
      hours: d.hours,
    }));
  }
  return [
    {
      date: dayjs(req.startDate).tz(TZ).format("YYYY-MM-DD"),
      leaveType: req.leaveType,
      hours: req.totalHours ?? 0,
    },
  ];
}

const emptyByType = () =>
  Object.fromEntries(
    LEAVE_TYPES.map((t) => [t, { approved: 0, pending: 0 }]),
  ) as LeaveSummary["byType"];

/**
 * Tính tổng hợp phép cho nhiều nhân viên trong 1 năm.
 * @param employeeIds null = tất cả nhân viên
 */
export async function getLeaveSummaries(
  employeeIds: number[] | null,
  year: number,
): Promise<Map<number, LeaveSummary>> {
  const yearStart = dayjs.tz(`${year}-01-01 00:00`, TZ).toDate();
  const yearEnd = dayjs.tz(`${year}-12-31 23:59:59`, TZ).toDate();

  const [balances, requests] = await Promise.all([
    prisma.leaveBalance.findMany({
      where: {
        year,
        ...(employeeIds ? { employeeId: { in: employeeIds } } : {}),
      },
    }),
    prisma.leaveRequest.findMany({
      where: {
        status: { in: ["pending", "approved"] },
        startDate: { lte: yearEnd },
        endDate: { gte: yearStart },
        ...(employeeIds ? { employeeId: { in: employeeIds } } : {}),
      },
      select: {
        employeeId: true,
        status: true,
        leaveType: true,
        startDate: true,
        totalHours: true,
        days: { select: { date: true, leaveType: true, hours: true } },
      },
    }),
  ]);

  const result = new Map<number, LeaveSummary>();
  const ensure = (employeeId: number) => {
    let s = result.get(employeeId);
    if (!s) {
      s = {
        year,
        annualDays: null,
        usedAnnual: 0,
        pendingAnnual: 0,
        remaining: null,
        available: null,
        byType: emptyByType(),
      };
      result.set(employeeId, s);
    }
    return s;
  };

  (employeeIds ?? []).forEach(ensure);
  balances.forEach((b) => (ensure(b.employeeId).annualDays = b.annualDays));

  const prefix = `${year}-`;
  for (const req of requests) {
    const s = ensure(req.employeeId);
    for (const e of expandLeave(req)) {
      if (!e.date.startsWith(prefix)) continue;
      const days = hoursToDays(e.hours);
      const stat = (s.byType[e.leaveType] ??= { approved: 0, pending: 0 });
      if (req.status === "approved") stat.approved += days;
      else stat.pending += days;
    }
  }

  for (const s of result.values()) {
    for (const stat of Object.values(s.byType)) {
      stat.approved = roundDays(stat.approved);
      stat.pending = roundDays(stat.pending);
    }
    s.usedAnnual = s.byType[ANNUAL_LEAVE_TYPE]?.approved ?? 0;
    s.pendingAnnual = s.byType[ANNUAL_LEAVE_TYPE]?.pending ?? 0;
    if (s.annualDays !== null) {
      s.remaining = roundDays(s.annualDays - s.usedAnnual);
      s.available = roundDays(s.annualDays - s.usedAnnual - s.pendingAnnual);
    }
  }

  return result;
}

export async function getLeaveSummary(employeeId: number, year: number) {
  const map = await getLeaveSummaries([employeeId], year);
  return map.get(employeeId)!;
}

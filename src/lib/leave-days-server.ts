// Chuẩn hoá + kiểm tra danh sách ngày nghỉ (dùng chung cho tạo đơn và sửa đơn)
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import customParseFormat from "dayjs/plugin/customParseFormat";
import { prisma } from "@/lib/prisma";
import { LeaveStatus } from "../../generated/prisma";
import {
  LEAVE_LABEL,
  LEAVE_TYPES,
  formatPeriod,
  groupLeavePeriods,
  hoursToDays,
  LeaveDayInput,
  LeaveSessionCode,
  SESSION_TIME,
  dayTimes,
  isValidTime,
  sessionFromTime,
  toMinutes,
  workHoursBetween,
} from "@/lib/leave-shared";
import { TZ, dbDateKey } from "@/lib/leave-balance";

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(customParseFormat);

export const fmtDay = (key: string) =>
  dayjs(key, "YYYY-MM-DD").format("DD/MM/YYYY");

export interface LeaveDayRow {
  date: string; // YYYY-MM-DD
  startTime: string;
  endTime: string;
  leaveType: string;
  session: LeaveSessionCode;
  hours: number;
}

export interface NormalizedLeave {
  dayRows: LeaveDayRow[];
  totalHours: number;
  start: Date;
  end: Date;
  /** Loại phép chính = loại có nhiều giờ nhất (dùng cho báo cáo cũ) */
  leaveType: string;
}

/** Trả về { error } nếu dữ liệu sai, ngược lại dữ liệu đã chuẩn hoá */
export function normalizeLeaveDays(
  raw: unknown,
): { error: string } | NormalizedLeave {
  const rawDays: LeaveDayInput[] = Array.isArray(raw) ? raw : [];
  if (rawDays.length === 0) return { error: "Vui lòng chọn ít nhất 1 ngày nghỉ." };
  if (rawDays.length > 120) return { error: "Một đơn tối đa 120 ngày nghỉ." };

  const days = rawDays
    .map((d) => {
      // client cũ chỉ gửi session → quy ra giờ
      const fallback =
        SESSION_TIME[(d.session ?? "FULL") as LeaveSessionCode] ??
        SESSION_TIME.FULL;
      return {
        date: String(d.date ?? ""),
        startTime: d.startTime ?? fallback.start,
        endTime: d.endTime ?? fallback.end,
        leaveType: String(d.leaveType ?? ""),
      };
    })
    .sort((a, b) =>
      a.date === b.date
        ? a.startTime.localeCompare(b.startTime)
        : a.date.localeCompare(b.date),
    );

  for (const d of days) {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(d.date) ||
      !dayjs(d.date, "YYYY-MM-DD", true).isValid()
    )
      return { error: `Ngày nghỉ không hợp lệ: ${d.date}` };
    if (
      !isValidTime(d.startTime) ||
      !isValidTime(d.endTime) ||
      toMinutes(d.startTime) >= toMinutes(d.endTime)
    )
      return { error: `Giờ nghỉ ngày ${fmtDay(d.date)} không hợp lệ.` };
    if (workHoursBetween(d.startTime, d.endTime) <= 0)
      return {
        error: `Khoảng ${d.startTime}–${d.endTime} ngày ${fmtDay(d.date)} không nằm trong giờ làm việc.`,
      };
    if (!(LEAVE_TYPES as readonly string[]).includes(d.leaveType))
      return { error: `Loại phép không hợp lệ (${fmtDay(d.date)}).` };
  }

  // Các khoảng giờ trong cùng 1 ngày không được chồng nhau
  for (let i = 1; i < days.length; i++) {
    const prev = days[i - 1];
    const cur = days[i];
    if (prev.date === cur.date && toMinutes(cur.startTime) < toMinutes(prev.endTime))
      return { error: `Ngày ${fmtDay(cur.date)} có các khoảng giờ bị chồng nhau.` };
  }

  const dayRows: LeaveDayRow[] = days.map((d) => ({
    ...d,
    session: sessionFromTime(d.startTime, d.endTime),
    hours: workHoursBetween(d.startTime, d.endTime),
  }));
  const totalHours =
    Math.round(dayRows.reduce((s, d) => s + d.hours, 0) * 100) / 100;

  const first = dayRows[0];
  const last = dayRows[dayRows.length - 1];
  const start = dayjs.tz(`${first.date} ${first.startTime}`, TZ).toDate();
  const end = dayjs.tz(`${last.date} ${last.endTime}`, TZ).toDate();

  const hoursByType: Record<string, number> = {};
  dayRows.forEach(
    (d) => (hoursByType[d.leaveType] = (hoursByType[d.leaveType] ?? 0) + d.hours),
  );
  const leaveType = Object.entries(hoursByType).sort((a, b) => b[1] - a[1])[0][0];

  return { dayRows, totalHours, start, end, leaveType };
}

/** Tìm đơn đang chờ / đã duyệt bị trùng giờ. Trả về câu báo lỗi hoặc null. */
export async function findLeaveOverlap(
  employeeId: number,
  n: NormalizedLeave,
  excludeId?: number,
): Promise<string | null> {
  const existing = await prisma.leaveRequest.findMany({
    where: {
      employeeId,
      ...(excludeId ? { id: { not: excludeId } } : {}),
      status: { in: [LeaveStatus.pending, LeaveStatus.approved] },
      startDate: { lte: n.end },
      endDate: { gte: n.start },
    },
    select: {
      id: true,
      startDate: true,
      endDate: true,
      days: {
        select: { date: true, session: true, startTime: true, endTime: true },
      },
    },
  });
  for (const ex of existing) {
    // ngày → các khoảng [phút bắt đầu, phút kết thúc)
    const exIntervals = new Map<string, [number, number][]>();
    const push = (k: string, iv: [number, number]) =>
      exIntervals.set(k, [...(exIntervals.get(k) ?? []), iv]);
    if (ex.days.length > 0) {
      ex.days.forEach((d) => {
        const t = dayTimes(d);
        push(dbDateKey(d.date), [toMinutes(t.start), toMinutes(t.end)]);
      });
    } else {
      // đơn cũ dạng khoảng liên tục
      const exStart = dayjs(ex.startDate).tz(TZ);
      const exEnd = dayjs(ex.endDate).tz(TZ);
      let cur = exStart.startOf("day");
      while (!cur.isAfter(exEnd, "day")) {
        const k = cur.format("YYYY-MM-DD");
        const from = cur.isSame(exStart, "day")
          ? exStart.hour() * 60 + exStart.minute()
          : 0;
        const to = cur.isSame(exEnd, "day")
          ? exEnd.hour() * 60 + exEnd.minute()
          : 24 * 60;
        push(k, [from, to]);
        cur = cur.add(1, "day");
      }
    }
    for (const d of n.dayRows) {
      const a1 = toMinutes(d.startTime);
      const b1 = toMinutes(d.endTime);
      const clash = (exIntervals.get(d.date) ?? []).some(
        ([a2, b2]) => a1 < b2 && a2 < b1,
      );
      if (clash)
        return `Ngày ${fmtDay(d.date)} (${d.startTime}–${d.endTime}) trùng với đơn nghỉ #${ex.id} (đang chờ hoặc đã duyệt).`;
    }
  }
  return null;
}

/** Mô tả các khoảng nghỉ (gộp ngày liên tiếp), mỗi khoảng 1 dòng */
export function describeLeaveDays(
  days: {
    date: string;
    session: string;
    startTime?: string | null;
    endTime?: string | null;
    leaveType: string;
    hours: number;
  }[],
) {
  return groupLeavePeriods(
    days.map((d) => ({ ...d, session: d.session as LeaveSessionCode })),
  ).map(
    (p) =>
      `${formatPeriod(p)} · ${p.leaveType} (${LEAVE_LABEL[p.leaveType] ?? ""}) · ${hoursToDays(p.hours)} ngày`,
  );
}

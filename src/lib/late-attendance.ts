// DS đi trễ / không chấm công theo từng ngày trong 1 khoảng ngày.
// Cùng quy tắc với cảnh báo chấm công (src/lib/attendance-alert.ts):
//  - chỉ ngày làm việc (thứ 2 – thứ 7, trừ ngày lễ)
//  - nhân viên đang làm, đã nhận việc, không thuộc danh sách miễn cảnh báo
//  - Không chấm công: cả ngày không quẹt lần nào, không có đơn nghỉ ĐÃ DUYỆT phủ giờ vào ca
//  - Lần quẹt đầu tiên từ 12:00 trở đi (dù có 1 hay 2 lần quẹt) → Quên chấm vào, không tính trễ
//  - Chỉ quẹt 1 lần (máy ghi lần đó là giờ vào):
//      từ 12:00 trở đi → Quên chấm vào (lần quẹt là giờ ra, không tính trễ)
//      trước 12:00     → Quên chấm ra (+ Đi trễ nếu sau 08:00)
//  - Đi trễ: giờ vào sau 08:00, trừ khi có đơn nghỉ đã duyệt phủ từ 08:00 tới giờ vào
//  - Đơn nghỉ đã duyệt phủ buổi sáng → không báo quên chấm vào; phủ buổi chiều → không báo quên chấm ra
import "server-only";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import { prisma } from "@/lib/prisma";
import { toMinutes } from "@/lib/leave-shared";
import {
  ALERT_TZ,
  CHECK_TIME,
  SHIFT_START,
  dbDate,
  leaveIntervals,
  vnNow,
} from "@/lib/attendance-alert";
import type { BrandType, Prisma } from "../../generated/prisma";

dayjs.extend(utc);
dayjs.extend(timezone);

/** Khoảng ngày tối đa mỗi lần xem */
export const MAX_RANGE_DAYS = 62;

export type LateKind = "late" | "missing" | "noIn" | "noOut";

/** Mốc phân biệt lần quẹt duy nhất là giờ vào (trước) hay giờ ra (từ mốc này) */
export const SINGLE_PUNCH_SPLIT = "12:00";
/** Giờ kết thúc ca: hôm nay chỉ báo quên chấm ra sau giờ này */
export const SHIFT_END = "17:00";
const AFTERNOON_START = "13:00";

export interface LateRow {
  date: string; // YYYY-MM-DD
  /** Một người / một ngày có thể vừa đi trễ vừa quên chấm ra */
  kinds: LateKind[];
  employeeId: number;
  employeeCode: string;
  name: string;
  brand: string | null;
  department: string | null;
  position: string | null;
  checkIn: string | null; // HH:mm giờ VN
  checkOut: string | null;
  lateMinutes: number;
}

export interface LateResult {
  from: string;
  to: string;
  workDays: number;
  /** Số nhân viên đang xét (trong phạm vi) */
  employees: number;
  rows: LateRow[];
}

export interface LateQuery {
  from: string;
  to: string;
  /** null = tất cả chi nhánh */
  brand: BrandType | null;
  departmentId?: number | null;
  q?: string | null;
}

const keyOf = (d: Date) => dayjs.utc(d).format("YYYY-MM-DD");
const vnTime = (d: Date | null) => (d ? dayjs(d).tz(ALERT_TZ).format("HH:mm") : null);

export async function computeLateAttendance(query: LateQuery): Promise<LateResult> {
  const { from, to } = query;
  const now = vnNow();
  const todayKey = now.format("YYYY-MM-DD");
  const nowMin = now.hour() * 60 + now.minute();

  // Ngày làm việc trong khoảng (bỏ Chủ nhật, ngày lễ, ngày tương lai)
  const holidays = await prisma.holiday.findMany({
    where: { date: { gte: dbDate(from), lte: dbDate(to) } },
    select: { date: true },
  });
  const holidaySet = new Set(holidays.map((h) => keyOf(h.date)));
  const days: string[] = [];
  for (let d = dayjs(from); d.format("YYYY-MM-DD") <= to; d = d.add(1, "day")) {
    const k = d.format("YYYY-MM-DD");
    if (k > todayKey) break;
    if (d.day() === 0 || holidaySet.has(k)) continue;
    days.push(k);
  }
  const result: LateResult = { from, to, workDays: days.length, employees: 0, rows: [] };
  if (days.length === 0) return result;

  const q = query.q?.trim();
  const empWhere: Prisma.EmployeeWhereInput = {
    isActive: true,
    attendanceAlertExempt: null,
    ...(query.brand ? { brand: query.brand } : {}),
    ...(query.departmentId ? { workInfo: { departmentId: query.departmentId } } : {}),
    ...(q ? { OR: [{ name: { contains: q } }, { employeeCode: { contains: q } }] } : {}),
  };
  const employees = await prisma.employee.findMany({
    where: empWhere,
    select: {
      id: true,
      employeeCode: true,
      name: true,
      brand: true,
      workInfo: {
        select: {
          joinedTBD: true,
          department: { select: { name: true } },
          position: { select: { name: true } },
        },
      },
    },
  });
  result.employees = employees.length;
  if (employees.length === 0) return result;
  const ids = employees.map((e) => e.id);

  const first = days[0];
  const last = days[days.length - 1];
  const rangeStart = dayjs.tz(`${first} 00:00`, ALERT_TZ).toDate();
  const rangeEnd = dayjs.tz(`${last} 23:59:59`, ALERT_TZ).toDate();
  const [attendance, leaves] = await Promise.all([
    prisma.attendance.findMany({
      where: { employeeId: { in: ids }, date: { gte: dbDate(first), lte: dbDate(last) } },
      select: { employeeId: true, date: true, checkInTime: true, checkOutTime: true },
    }),
    prisma.leaveRequest.findMany({
      where: {
        employeeId: { in: ids },
        status: "approved",
        OR: [
          { days: { some: { date: { gte: dbDate(first), lte: dbDate(last) } } } },
          { days: { none: {} }, startDate: { lte: rangeEnd }, endDate: { gte: rangeStart } },
        ],
      },
      select: {
        employeeId: true,
        startDate: true,
        endDate: true,
        days: { select: { date: true, session: true, startTime: true, endTime: true } },
      },
    }),
  ]);

  const attBy = new Map<string, (typeof attendance)[number]>();
  for (const a of attendance) attBy.set(`${a.employeeId}|${keyOf(a.date)}`, a);
  const leavesBy = new Map<number, typeof leaves>();
  for (const l of leaves) {
    const arr = leavesBy.get(l.employeeId) ?? [];
    arr.push(l);
    leavesBy.set(l.employeeId, arr);
  }
  /** Có đơn nghỉ đã duyệt phủ trọn [a, b] phút trong ngày `key` */
  const leaveCovers = (empId: number, key: string, a: number, b: number) =>
    (leavesBy.get(empId) ?? []).some((l) =>
      leaveIntervals(key, l).some(([s, e]) => s <= a && e >= b),
    );
  /** Có đơn nghỉ đã duyệt giao với [08:00, 08:30] (như cảnh báo chấm công) */
  const leaveTouchesStart = (empId: number, key: string) => {
    const a = toMinutes(SHIFT_START);
    const b = toMinutes(CHECK_TIME);
    return (leavesBy.get(empId) ?? []).some((l) =>
      leaveIntervals(key, l).some(([s, e]) => s <= b && e > a),
    );
  };

  const shiftStart = toMinutes(SHIFT_START);
  const checkTime = toMinutes(CHECK_TIME);
  const split = toMinutes(SINGLE_PUNCH_SPLIT);
  const shiftEnd = toMinutes(SHIFT_END);
  const afternoon = toMinutes(AFTERNOON_START);
  const minOf = (d: Date) => {
    const t = dayjs(d).tz(ALERT_TZ);
    return t.hour() * 60 + t.minute();
  };

  for (const key of days) {
    const isToday = key === todayKey;
    // Hôm nay trước 08:30: chưa đủ dữ liệu để kết luận "không chấm công"
    const canJudgeMissing = !isToday || nowMin >= checkTime;
    // Hôm nay trước 17:00: mọi người chưa về → chưa báo quên chấm ra
    const canJudgeOut = !isToday || nowMin >= shiftEnd;
    for (const e of employees) {
      const joined = e.workInfo?.joinedTBD;
      if (joined && dayjs(joined).tz(ALERT_TZ).format("YYYY-MM-DD") > key) continue;
      const att = attBy.get(`${e.id}|${key}`);
      const base = {
        date: key,
        employeeId: e.id,
        employeeCode: e.employeeCode,
        name: e.name,
        brand: e.brand ?? null,
        department: e.workInfo?.department?.name ?? null,
        position: e.workInfo?.position?.name ?? null,
      };
      const push = (kinds: LateKind[], checkIn: Date | null, checkOut: Date | null, lateMinutes = 0) => {
        if (kinds.length)
          result.rows.push({ ...base, kinds, checkIn: vnTime(checkIn), checkOut: vnTime(checkOut), lateMinutes });
      };
      /** Đi trễ nếu vào sau 08:00 và không có đơn nghỉ phủ từ 08:00 tới giờ vào */
      const lateOf = (inMin: number) =>
        inMin > shiftStart && !leaveCovers(e.id, key, shiftStart, inMin) ? inMin - shiftStart : 0;

      const inT = att?.checkInTime ?? null;
      const outT = att?.checkOutTime ?? null;

      // Cả ngày không quẹt lần nào
      if (!inT && !outT) {
        if (canJudgeMissing && !leaveTouchesStart(e.id, key)) push(["missing"], null, null);
        continue;
      }

      // Đủ giờ vào + giờ ra
      if (inT && outT) {
        const inMin = minOf(inT);
        // Lần quẹt đầu từ 12:00 trở đi = không có quẹt buổi sáng → quên chấm vào, không tính trễ
        if (inMin >= split) {
          if (!leaveCovers(e.id, key, shiftStart, split)) push(["noIn"], inT, outT);
          continue;
        }
        const late = lateOf(inMin);
        if (late) push(["late"], inT, outT, late);
        continue;
      }

      // Chỉ 1 lần quẹt
      const punch = (inT ?? outT)!;
      const p = minOf(punch);
      if (p >= split) {
        // Lần quẹt là giờ ra → quên chấm vào (trừ khi nghỉ buổi sáng có phép)
        if (!leaveCovers(e.id, key, shiftStart, split)) push(["noIn"], null, punch);
        continue;
      }
      // Lần quẹt là giờ vào
      const late = lateOf(p);
      const kinds: LateKind[] = [];
      if (late) kinds.push("late");
      if (canJudgeOut && !leaveCovers(e.id, key, afternoon, shiftEnd)) kinds.push("noOut");
      push(kinds, punch, null, late);
    }
  }

  result.rows.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      (a.department ?? "~").localeCompare(b.department ?? "~", "vi") ||
      a.name.localeCompare(b.name, "vi"),
  );
  return result;
}

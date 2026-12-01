// Dùng chung client + server cho nghiệp vụ nghỉ phép theo ngày

export const LEAVE_TYPES = ["PN", "NB", "PC", "PT", "Cgt", "PB", "TS", "PR"] as const;
export type LeaveTypeCode = (typeof LEAVE_TYPES)[number];

export const LEAVE_LABEL: Record<string, string> = {
  PN: "Phép năm",
  NB: "Nghỉ bù",
  PC: "Phép cưới",
  Cgt: "Công tác",
  PB: "Phép bệnh",
  TS: "Thai sản",
  PR: "Phép riêng",
  PT: "Phép tang",
};

export const LEAVE_OPTIONS = [
  { value: "PN", label: "PN - Phép năm" },
  { value: "NB", label: "NB - Nghỉ bù" },
  { value: "PC", label: "PC - Phép cưới" },
  { value: "Cgt", label: "CGT - Công tác" },
  { value: "PB", label: "PB - Phép bệnh" },
  { value: "TS", label: "TS - Thai sản" },
  { value: "PR", label: "PR - Phép riêng" },
  { value: "PT", label: "PT - Phép tang" },
];

/** Loại phép bị trừ vào quỹ phép năm */
export const ANNUAL_LEAVE_TYPE = "PN";

export const HOURS_PER_DAY = 8;

export const LEAVE_SESSIONS = ["FULL", "AM", "PM"] as const;
export type LeaveSessionCode = (typeof LEAVE_SESSIONS)[number];

export const SESSION_LABEL: Record<LeaveSessionCode, string> = {
  FULL: "Cả ngày",
  AM: "Buổi sáng",
  PM: "Buổi chiều",
};

export const SESSION_HOURS: Record<LeaveSessionCode, number> = {
  FULL: 8,
  AM: 4,
  PM: 4,
};

/** Giờ bắt đầu / kết thúc (giờ VN) của từng buổi */
export const SESSION_TIME: Record<
  LeaveSessionCode,
  { start: string; end: string }
> = {
  FULL: { start: "08:00", end: "17:00" },
  AM: { start: "08:00", end: "12:00" },
  PM: { start: "13:00", end: "17:00" },
};

export interface LeaveDayInput {
  date: string; // YYYY-MM-DD (giờ VN)
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  leaveType: string;
  session?: LeaveSessionCode; // suy ra từ giờ, gửi kèm để tương thích
}

/** Khung giờ làm việc (giờ VN) — nghỉ trưa 12:00–13:00 không tính */
export const WORK_WINDOWS: [string, string][] = [
  ["08:00", "12:00"],
  ["13:00", "17:00"],
];

export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export const isValidTime = (v: unknown): v is string =>
  typeof v === "string" &&
  /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

/** Số giờ làm việc nằm trong khoảng [start, end) */
export function workHoursBetween(start: string, end: string) {
  const a = toMinutes(start);
  const b = toMinutes(end);
  let mins = 0;
  for (const [ws, we] of WORK_WINDOWS) {
    mins += Math.max(0, Math.min(b, toMinutes(we)) - Math.max(a, toMinutes(ws)));
  }
  return Math.round((mins / 60) * 100) / 100;
}

/** Suy ra buổi từ khoảng giờ: chạm cả sáng và chiều = FULL */
export function sessionFromTime(start: string, end: string): LeaveSessionCode {
  const a = toMinutes(start);
  const b = toMinutes(end);
  const touches = ([ws, we]: [string, string]) =>
    Math.min(b, toMinutes(we)) > Math.max(a, toMinutes(ws));
  const am = touches(WORK_WINDOWS[0]);
  const pm = touches(WORK_WINDOWS[1]);
  if (am && pm) return "FULL";
  return pm ? "PM" : "AM";
}

/** Giờ của 1 dòng ngày nghỉ (dòng cũ chưa có giờ → lấy theo buổi) */
export function dayTimes(d: {
  session: LeaveSessionCode;
  startTime?: string | null;
  endTime?: string | null;
}) {
  return {
    start: d.startTime || SESSION_TIME[d.session].start,
    end: d.endTime || SESSION_TIME[d.session].end,
  };
}

export interface LeaveTypeStat {
  approved: number; // số ngày đã duyệt
  pending: number; // số ngày đang chờ duyệt
}

export interface LeaveSummary {
  year: number;
  /** null = HR chưa nhập số phép năm */
  annualDays: number | null;
  usedAnnual: number;
  pendingAnnual: number;
  /** Còn lại sau khi trừ phép đã duyệt */
  remaining: number | null;
  /** Còn có thể xin (đã trừ cả phép đang chờ duyệt) */
  available: number | null;
  byType: Record<string, LeaveTypeStat>;
}

export const roundDays = (n: number) => Math.round(n * 100) / 100;

export const hoursToDays = (h: number) => roundDays(h / HOURS_PER_DAY);

export interface LeaveDayRecord {
  date: string; // ISO từ cột @db.Date (00:00 UTC)
  session: LeaveSessionCode;
  startTime?: string | null;
  endTime?: string | null;
  leaveType: string;
  hours: number;
}

const ddmm = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return { short: `${d}/${m}`, full: `${d}/${m}/${y}` };
};

/** Tóm tắt ngày nghỉ của 1 đơn theo khoảng: "01/12 → 05/12, 08/12 (08:00-12:00)" */
export function summarizeLeaveDays(days: LeaveDayRecord[] | undefined) {
  if (!days || days.length === 0) return "";
  return groupLeavePeriods(days)
    .map((p) => {
      const range =
        p.from === p.to
          ? ddmm(p.from).short
          : `${ddmm(p.from).short} → ${ddmm(p.to).short}`;
      const full = p.startTime === "08:00" && p.endTime === "17:00";
      return full ? range : `${range} (${p.startTime}-${p.endTime})`;
    })
    .join(", ");
}

/** Các loại phép có trong đơn, ví dụ "PN, PB" */
export function leaveTypesOf(req: {
  leaveType: string;
  days?: LeaveDayRecord[];
}) {
  if (!req.days || req.days.length === 0) return [req.leaveType];
  return Array.from(new Set(req.days.map((d) => d.leaveType)));
}

export const formatDayFull = (iso: string) => ddmm(iso).full;

// ===================== Khoảng nghỉ =====================

/** Ngày làm việc kế tiếp (bỏ qua Chủ nhật), dạng YYYY-MM-DD */
export function nextWorkingDay(key: string) {
  const d = new Date(`${key}T00:00:00Z`);
  do {
    d.setUTCDate(d.getUTCDate() + 1);
  } while (d.getUTCDay() === 0);
  return d.toISOString().slice(0, 10);
}

/** Ngày kế tiếp theo lịch (kể cả Chủ nhật) */
export function nextDay(key: string) {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export const isSunday = (key: string) =>
  new Date(`${key}T00:00:00Z`).getUTCDay() === 0;

/** Các ngày trong khoảng [from, to], bỏ qua Chủ nhật (trừ khi includeSunday) */
export function workingDaysBetween(
  from: string,
  to: string,
  includeSunday = false,
) {
  const out: string[] = [];
  const d = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (d <= end && out.length < 400) {
    if (includeSunday || d.getUTCDay() !== 0)
      out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export interface LeavePeriodInput {
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD
  startTime: string; // giờ bắt đầu ngày đầu tiên
  endTime: string; // giờ kết thúc ngày cuối cùng
  leaveType: string;
  /** Tính cả Chủ nhật (nhân viên được phân công làm Chủ nhật) */
  includeSunday?: boolean;
}

/** Tách 1 khoảng nghỉ thành từng ngày (bỏ Chủ nhật, trừ khi includeSunday) */
export function expandPeriod(p: LeavePeriodInput): LeaveDayInput[] {
  return workingDaysBetween(p.from, p.to, !!p.includeSunday).map((date) => ({
    date,
    leaveType: p.leaveType,
    startTime: date === p.from ? p.startTime : WORK_WINDOWS[0][0],
    endTime: date === p.to ? p.endTime : WORK_WINDOWS[1][1],
  }));
}

export interface LeavePeriod {
  from: string;
  to: string;
  startTime: string;
  endTime: string;
  leaveType: string;
  hours: number;
  dayCount: number; // số ngày có nghỉ trong khoảng
}

/** Gộp các ngày liên tiếp (cùng loại phép, nối liền giờ) thành khoảng */
export function groupLeavePeriods(
  days: {
    date: string;
    session: LeaveSessionCode;
    startTime?: string | null;
    endTime?: string | null;
    leaveType: string;
    hours: number;
  }[],
): LeavePeriod[] {
  const sorted = days
    .map((d) => ({ ...d, key: d.date.slice(0, 10), t: dayTimes(d) }))
    .sort((a, b) =>
      a.key === b.key
        ? a.t.start.localeCompare(b.t.start)
        : a.key.localeCompare(b.key),
    );
  const out: LeavePeriod[] = [];
  for (const d of sorted) {
    const last = out[out.length - 1];
    if (
      last &&
      last.leaveType === d.leaveType &&
      last.endTime === WORK_WINDOWS[1][1] &&
      d.t.start === WORK_WINDOWS[0][0] &&
      (nextWorkingDay(last.to) === d.key || nextDay(last.to) === d.key)
    ) {
      last.to = d.key;
      last.endTime = d.t.end;
      last.hours = roundDays(last.hours + d.hours);
      last.dayCount++;
    } else {
      out.push({
        from: d.key,
        to: d.key,
        startTime: d.t.start,
        endTime: d.t.end,
        leaveType: d.leaveType,
        hours: d.hours,
        dayCount: 1,
      });
    }
  }
  return out;
}

/** "08:00 01/12/2026 → 17:00 05/12/2026" */
export function formatPeriod(p: {
  from: string;
  to: string;
  startTime: string;
  endTime: string;
}) {
  if (p.from === p.to)
    return `${formatDayFull(p.from)} · ${p.startTime} – ${p.endTime}`;
  return `${p.startTime} ${formatDayFull(p.from)} → ${p.endTime} ${formatDayFull(p.to)}`;
}

// Báo cáo nhân sự tổng hợp (chấm công + nghỉ phép + nhân sự).
// Mọi phép đếm/cộng chạy trong MySQL (GROUP BY), server chỉ trả về vài chục KB
// thay vì hàng chục nghìn dòng chấm công thô như trước.
// File này không import gì lúc chạy để có thể kiểm thử trực tiếp bằng node.

/** Giờ vào ca / tan ca (giờ Việt Nam) dùng để tính đi muộn / về sớm */
export const SHIFT_START = "08:00:00";
export const SHIFT_END = "17:00:00";
/** Khoảng ngày dài hơn mức này thì biểu đồ gom theo tháng */
const DAILY_LIMIT_DAYS = 62;

type RawRunner = {
  $queryRawUnsafe<T = unknown>(query: string, ...values: unknown[]): Promise<T>;
};

export interface ReportParams {
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD
  departmentId?: number | null;
  brand?: "TBD" | "TMP" | null;
}

export interface ReportEmployeeRow {
  id: number;
  code: string;
  name: string;
  brand: string | null;
  department: string | null;
  isActive: boolean;
  workDays: number;
  late: number;
  early: number;
  noCheckout: number;
  leaveRequests: number;
  leaveApprovedHours: number;
  leavePending: number;
}

export interface ReportTrendPoint {
  key: string;
  label: string;
  present: number;
  onTime: number;
  late: number;
  early: number;
  noCheckout: number;
  rate: number | null; // % có chấm công so với nhân sự đang làm
}

export interface ReportSummary {
  range: { from: string; to: string; workingDays: number };
  departments: { id: number; name: string; abbreviation: string }[];
  kpi: {
    active: number;
    activeTBD: number;
    activeTMP: number;
    presentDays: number;
    expectedDays: number;
    attendanceRate: number | null;
    late: number;
    lateRate: number | null;
    early: number;
    noCheckout: number;
    leave: {
      total: number;
      approved: number;
      pending: number;
      rejected: number;
      revoked: number;
      approvedHours: number;
    };
  };
  trend: { granularity: "day" | "month"; points: ReportTrendPoint[] };
  leaveByType: {
    type: string;
    approvedHours: number;
    approvedRequests: number;
    pendingRequests: number;
  }[];
  headcount: { department: string; TBD: number; TMP: number; total: number }[];
  employees: ReportEmployeeRow[];
  pending: {
    id: number;
    code: string;
    name: string;
    department: string | null;
    leaveType: string;
    startDate: string;
    endDate: string;
    totalHours: number;
    createdAt: string;
  }[];
  generatedAt: string;
}

const n = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
const round1 = (v: number) => Math.round(v * 10) / 10;
const pctOrNull = (a: number, b: number) => (b > 0 ? round1((a / b) * 100) : null);

/** Ngày hiện tại theo giờ VN dạng YYYY-MM-DD */
export function todayVN() {
  return new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
}

const isSunday = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getUTCDay() === 0;

function addDays(ymd: string, days: number) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Đếm ngày làm việc (thứ 2 – thứ 7) trong [from, to] */
export function countWorkingDays(from: string, to: string) {
  let c = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) if (!isSunday(d)) c++;
  return c;
}

const dayLabel = (ymd: string) => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}`;
const monthLabel = (ym: string) => `T${Number(ym.slice(5, 7))}/${ym.slice(0, 4)}`;

export async function buildReportSummary(
  db: RawRunner,
  { from, to, departmentId, brand }: ReportParams,
): Promise<ReportSummary> {
  // Lọc phạm vi nhân sự dùng chung cho mọi truy vấn (tham số hoá, không nối chuỗi giá trị)
  let scope = "";
  const scopeVals: unknown[] = [];
  if (brand) {
    scope += " AND e.brand = ?";
    scopeVals.push(brand);
  }
  if (departmentId) {
    scope += " AND w.departmentId = ?";
    scopeVals.push(departmentId);
  }

  // Mốc thời gian đơn nghỉ (DateTime UTC) tương ứng 00:00 → 23:59 giờ VN
  const fromUtc = new Date(`${from}T00:00:00+07:00`);
  const toUtc = new Date(`${to}T23:59:59.999+07:00`);

  // Chủ nhật là ngày làm thêm, giờ giấc tuỳ ý nên không tính đi muộn / về sớm
  const late = `(DAYOFWEEK(a.date) <> 1 AND TIME(CONVERT_TZ(a.checkInTime,'+00:00','+07:00')) > '${SHIFT_START}')`;
  const early = `(DAYOFWEEK(a.date) <> 1 AND a.checkOutTime IS NOT NULL AND TIME(CONVERT_TZ(a.checkOutTime,'+00:00','+07:00')) < '${SHIFT_END}')`;

  // Mỗi dòng = 1 phần đơn nghỉ trong kỳ. Đơn có chi tiết theo ngày thì chỉ lấy các ngày
  // nằm trong kỳ (đúng loại phép từng ngày); đơn cũ không có chi tiết thì chia giờ
  // theo tỷ lệ số ngày của đơn rơi vào kỳ (vd. thai sản 6 tháng không dồn hết vào 1 tháng).
  const leaveLines = `
    SELECT r.id rid, r.employeeId, d.leaveType, r.status, d.hours
      FROM LeaveRequestDay d JOIN LeaveRequest r ON r.id = d.leaveRequestId
     WHERE d.date BETWEEN ? AND ?
    UNION ALL
    SELECT r.id, r.employeeId, r.leaveType, r.status,
           r.totalHours
             * (DATEDIFF(LEAST(DATE(CONVERT_TZ(r.endDate,'+00:00','+07:00')), ?),
                         GREATEST(DATE(CONVERT_TZ(r.startDate,'+00:00','+07:00')), ?)) + 1)
             / (DATEDIFF(DATE(CONVERT_TZ(r.endDate,'+00:00','+07:00')),
                         DATE(CONVERT_TZ(r.startDate,'+00:00','+07:00'))) + 1)
      FROM LeaveRequest r
     WHERE r.startDate <= ? AND r.endDate >= ?
       AND NOT EXISTS (SELECT 1 FROM LeaveRequestDay d2 WHERE d2.leaveRequestId = r.id)`;
  const leaveVals = [from, to, to, from, toUtc, fromUtc];

  const [employees, departments, daily, perEmployee, leaveByEmpType, leaveByEmpStatus, pending] =
    await Promise.all([
      db.$queryRawUnsafe<
        {
          id: number;
          code: string;
          name: string;
          brand: string | null;
          isActive: number;
          deptName: string | null;
        }[]
      >(
        `SELECT e.id, e.employeeCode code, e.name, e.brand, e.isActive, d.name deptName
           FROM Employee e
           LEFT JOIN WorkInfo w ON w.employeeId = e.id
           LEFT JOIN Department d ON d.id = w.departmentId
          WHERE 1 = 1 ${scope}`,
        ...scopeVals,
      ),
      db.$queryRawUnsafe<{ id: number; name: string; abbreviation: string }[]>(
        "SELECT id, name, abbreviation FROM Department ORDER BY name",
      ),
      db.$queryRawUnsafe<Record<string, unknown>[]>(
        `SELECT DATE_FORMAT(a.date, '%Y-%m-%d') day,
                COUNT(*) present,
                SUM(e.isActive) presentActive,
                SUM(${late}) late,
                SUM(${early}) early,
                SUM(a.checkOutTime IS NULL) noCheckout
           FROM Attendance a
           JOIN Employee e ON e.id = a.employeeId
           LEFT JOIN WorkInfo w ON w.employeeId = e.id
          WHERE a.date BETWEEN ? AND ? AND a.checkInTime IS NOT NULL ${scope}
          GROUP BY a.date
          ORDER BY a.date`,
        from,
        to,
        ...scopeVals,
      ),
      db.$queryRawUnsafe<Record<string, unknown>[]>(
        `SELECT a.employeeId id,
                COUNT(*) workDays,
                SUM(${late}) late,
                SUM(${early}) early,
                SUM(a.checkOutTime IS NULL) noCheckout
           FROM Attendance a
          WHERE a.date BETWEEN ? AND ? AND a.checkInTime IS NOT NULL
          GROUP BY a.employeeId`,
        from,
        to,
      ),
      db.$queryRawUnsafe<Record<string, unknown>[]>(
        `SELECT x.employeeId id, x.leaveType type, x.status,
                COUNT(DISTINCT x.rid) reqs, SUM(x.hours) hours
           FROM (${leaveLines}) x
          GROUP BY x.employeeId, x.leaveType, x.status`,
        ...leaveVals,
      ),
      db.$queryRawUnsafe<Record<string, unknown>[]>(
        `SELECT x.employeeId id, x.status, COUNT(DISTINCT x.rid) reqs
           FROM (${leaveLines}) x
          GROUP BY x.employeeId, x.status`,
        ...leaveVals,
      ),
      db.$queryRawUnsafe<Record<string, unknown>[]>(
        `SELECT r.id, e.employeeCode code, e.name, dp.name department, r.leaveType,
                r.startDate, r.endDate, r.totalHours, r.createdAt
           FROM LeaveRequest r
           JOIN Employee e ON e.id = r.employeeId
           LEFT JOIN WorkInfo w ON w.employeeId = e.id
           LEFT JOIN Department dp ON dp.id = w.departmentId
          WHERE r.status = 'pending' ${scope}
          ORDER BY r.createdAt DESC
          LIMIT 8`,
        ...scopeVals,
      ),
    ]);

  // ── Nhân sự trong phạm vi ────────────────────────────────────────────────
  const empMap = new Map<number, ReportEmployeeRow>();
  const headMap = new Map<string, { department: string; TBD: number; TMP: number; total: number }>();
  let activeTBD = 0;
  let activeTMP = 0;
  for (const e of employees) {
    const isActive = n(e.isActive) === 1;
    empMap.set(Number(e.id), {
      id: Number(e.id),
      code: e.code,
      name: e.name,
      brand: e.brand,
      department: e.deptName,
      isActive,
      workDays: 0,
      late: 0,
      early: 0,
      noCheckout: 0,
      leaveRequests: 0,
      leaveApprovedHours: 0,
      leavePending: 0,
    });
    if (!isActive) continue;
    if (e.brand === "TMP") activeTMP++;
    else activeTBD++;
    const dep = e.deptName ?? "Chưa có phòng ban";
    const h = headMap.get(dep) ?? { department: dep, TBD: 0, TMP: 0, total: 0 };
    if (e.brand === "TMP") h.TMP++;
    else h.TBD++;
    h.total++;
    headMap.set(dep, h);
  }
  const active = activeTBD + activeTMP;

  // ── Chấm công ────────────────────────────────────────────────────────────
  for (const r of perEmployee) {
    const row = empMap.get(n(r.id));
    if (!row) continue;
    row.workDays = n(r.workDays);
    row.late = n(r.late);
    row.early = n(r.early);
    row.noCheckout = n(r.noCheckout);
  }

  const today = todayVN();
  const lastDay = to < today ? to : today;
  const workingDays = from <= lastDay ? countWorkingDays(from, lastDay) : 0;
  const expectedDays = active * workingDays;

  let presentDays = 0; // ngày công của nhân sự đang làm, không tính Chủ nhật
  let totalPresent = 0;
  let totalLate = 0;
  let totalEarly = 0;
  let totalNoOut = 0;
  for (const d of daily) {
    const day = String(d.day);
    totalPresent += n(d.present);
    totalLate += n(d.late);
    totalEarly += n(d.early);
    totalNoOut += n(d.noCheckout);
    if (!isSunday(day) && day <= lastDay) presentDays += n(d.presentActive);
  }

  const spanDays =
    (new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / 86_400_000 + 1;
  const granularity: "day" | "month" = spanDays > DAILY_LIMIT_DAYS ? "month" : "day";
  const buckets = new Map<string, ReportTrendPoint & { presentActive: number }>();
  for (const d of daily) {
    const day = String(d.day);
    const key = granularity === "day" ? day : day.slice(0, 7);
    const b =
      buckets.get(key) ??
      {
        key,
        label: granularity === "day" ? dayLabel(day) : monthLabel(key),
        present: 0,
        onTime: 0,
        late: 0,
        early: 0,
        noCheckout: 0,
        rate: null,
        presentActive: 0,
      };
    b.present += n(d.present);
    b.late += n(d.late);
    b.onTime = b.present - b.late;
    b.early += n(d.early);
    b.noCheckout += n(d.noCheckout);
    if (!isSunday(day)) b.presentActive += n(d.presentActive);
    buckets.set(key, b);
  }
  const points: ReportTrendPoint[] = [...buckets.values()].map((b) => {
    let days: number;
    if (granularity === "day") days = isSunday(b.key) ? 0 : 1;
    else {
      const mStart = `${b.key}-01`;
      const mEnd = addDays(`${addDays(mStart, 31).slice(0, 7)}-01`, -1);
      const s = mStart > from ? mStart : from;
      const e = mEnd < lastDay ? mEnd : lastDay;
      days = s <= e ? countWorkingDays(s, e) : 0;
    }
    const { presentActive, ...p } = b;
    return { ...p, rate: pctOrNull(presentActive, active * days) };
  });

  // ── Nghỉ phép ────────────────────────────────────────────────────────────
  const typeMap = new Map<string, { type: string; approvedHours: number; approvedRequests: number; pendingRequests: number }>();
  for (const r of leaveByEmpType) {
    const row = empMap.get(n(r.id));
    if (!row) continue;
    const type = String(r.type);
    const t = typeMap.get(type) ?? { type, approvedHours: 0, approvedRequests: 0, pendingRequests: 0 };
    if (r.status === "approved") {
      t.approvedHours += n(r.hours);
      t.approvedRequests += n(r.reqs);
      row.leaveApprovedHours += n(r.hours);
    } else if (r.status === "pending") t.pendingRequests += n(r.reqs);
    typeMap.set(type, t);
  }

  const leave = { total: 0, approved: 0, pending: 0, rejected: 0, revoked: 0, approvedHours: 0 };
  for (const r of leaveByEmpStatus) {
    const row = empMap.get(n(r.id));
    if (!row) continue;
    const c = n(r.reqs);
    const s = String(r.status) as "approved" | "pending" | "rejected" | "revoked";
    if (s in leave) leave[s] += c;
    if (s !== "revoked") {
      leave.total += c;
      row.leaveRequests += c;
    }
    if (s === "pending") row.leavePending += c;
  }
  const leaveByType = [...typeMap.values()]
    .map((t) => ({ ...t, approvedHours: round1(t.approvedHours) }))
    .sort((a, b) => b.approvedHours - a.approvedHours || b.pendingRequests - a.pendingRequests);
  leave.approvedHours = round1(leaveByType.reduce((s, t) => s + t.approvedHours, 0));

  // Bảng nhân viên: người đang làm + người đã nghỉ nhưng có phát sinh trong kỳ
  const employeesOut = [...empMap.values()]
    .filter((e) => e.isActive || e.workDays > 0 || e.leaveRequests > 0)
    .map((e) => ({ ...e, leaveApprovedHours: round1(e.leaveApprovedHours) }))
    .sort((a, b) => a.code.localeCompare(b.code, "vi", { numeric: true }));

  return {
    range: { from, to, workingDays },
    departments: departments.map((d) => ({ id: Number(d.id), name: d.name, abbreviation: d.abbreviation })),
    kpi: {
      active,
      activeTBD,
      activeTMP,
      presentDays,
      expectedDays,
      attendanceRate: pctOrNull(presentDays, expectedDays),
      late: totalLate,
      lateRate: pctOrNull(totalLate, totalPresent),
      early: totalEarly,
      noCheckout: totalNoOut,
      leave,
    },
    trend: { granularity, points },
    leaveByType,
    headcount: [...headMap.values()].sort((a, b) => b.total - a.total),
    employees: employeesOut,
    pending: pending.map((p) => ({
      id: n(p.id),
      code: String(p.code),
      name: String(p.name),
      department: (p.department as string) ?? null,
      leaveType: String(p.leaveType),
      startDate: new Date(p.startDate as string).toISOString(),
      endDate: new Date(p.endDate as string).toISOString(),
      totalHours: n(p.totalHours),
      createdAt: new Date(p.createdAt as string).toISOString(),
    })),
    generatedAt: new Date().toISOString(),
  };
}

// Cảnh báo "không có chấm công vào":
// mỗi ngày làm việc (thứ 2 – thứ 7, trừ ngày lễ), lúc 08:30 giờ VN, nhân viên đang làm
// chưa có giờ vào (Attendance.checkInTime) và không có đơn nghỉ ĐÃ DUYỆT phủ giờ vào ca
// → gửi email cho chính nhân viên, CC quản lý trực tiếp (Employee.manager).
// Mỗi nhân viên tối đa 1 email / ngày (bảng AttendanceAlertLog).
import "server-only";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/mail";
import { dayTimes, toMinutes } from "@/lib/leave-shared";
import { Prisma } from "../../generated/prisma";

dayjs.extend(utc);
dayjs.extend(timezone);

export const ALERT_TZ = "Asia/Ho_Chi_Minh";
/** Giờ vào ca */
export const SHIFT_START = "08:00";
/** Giờ xét + gửi email (giờ VN) */
export const CHECK_TIME = "08:30";
/**
 * Chốt an toàn: số người sẽ nhận email (không chấm công vào, không có phép) vượt quá
 * tỉ lệ này so với nhân sự đang làm → coi như dữ liệu chấm công lỗi (máy chưa đồng bộ), KHÔNG gửi ai.
 */
export const MAX_MISSING_RATIO = 0.3;

const KEY_ENABLED = "attendanceAlert.enabled";
const KEY_LAST_RUN = "attendanceAlert.lastRun";
const KEY_LAST_RESULT = "attendanceAlert.lastResult";

/** Kết quả lần chạy gửi thật gần nhất (kể cả bị chặn) — hiện cho Admin */
export interface LastResult {
  date: string;
  at: string;
  blocked: string | null;
  missing: number;
  active: number;
  missingRatio: number;
  sent: number;
  failed: number;
  skipped: number;
}

export async function getLastResult(): Promise<LastResult | null> {
  const v = (await prisma.appSetting.findUnique({ where: { key: KEY_LAST_RESULT } }))?.value;
  try {
    return v ? (JSON.parse(v) as LastResult) : null;
  } catch {
    return null;
  }
}

async function saveLastResult(r: LastResult) {
  const value = JSON.stringify(r);
  await prisma.appSetting.upsert({
    where: { key: KEY_LAST_RESULT },
    create: { key: KEY_LAST_RESULT, value },
    update: { value },
  });
}

const WEEKDAYS = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

const isDateKey = (s: unknown): s is string =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && dayjs(s, "YYYY-MM-DD").isValid();
/** "YYYY-MM-DD" → Date dùng cho cột @db.Date */
export const dbDate = (key: string) => new Date(`${key}T00:00:00.000Z`);
const keyOf = (d: Date) => dayjs.utc(d).format("YYYY-MM-DD");
export const vnNow = () => dayjs().tz(ALERT_TZ);
export const vnTodayKey = () => vnNow().format("YYYY-MM-DD");
export const fmtVnDate = (key: string) => dayjs(key).format("DD/MM/YYYY");
export const parseDateKey = (s: unknown) => (isDateKey(s) ? s : null);

// ───────────────────────── Cài đặt ─────────────────────────

export async function isAlertEnabled() {
  const row = await prisma.appSetting.findUnique({ where: { key: KEY_ENABLED } });
  return row?.value === "true"; // mặc định TẮT cho tới khi Admin bật
}

export async function setAlertEnabled(enabled: boolean, by: number) {
  await prisma.appSetting.upsert({
    where: { key: KEY_ENABLED },
    create: { key: KEY_ENABLED, value: String(enabled), updatedById: by },
    update: { value: String(enabled), updatedById: by },
  });
}

/**
 * Giành quyền chạy tự động cho ngày `key` (nhiều tiến trình / khởi động lại
 * cùng lúc thì chỉ 1 tiến trình chạy). Trả về true nếu giành được.
 */
export async function claimDailyRun(key: string) {
  await prisma.appSetting.createMany({
    data: [{ key: KEY_LAST_RUN, value: "" }],
    skipDuplicates: true,
  });
  const r = await prisma.appSetting.updateMany({
    where: { key: KEY_LAST_RUN, value: { not: key } },
    data: { value: key },
  });
  return r.count === 1;
}

export async function getLastRun() {
  return (await prisma.appSetting.findUnique({ where: { key: KEY_LAST_RUN } }))?.value || null;
}

// ───────────────────────── Xét danh sách ─────────────────────────

export interface AlertCandidate {
  employeeId: number;
  employeeCode: string;
  name: string;
  brand: string | null;
  department: string | null;
  email: string | null;
  manager: { id: number; name: string; email: string | null } | null;
  /** Không có lần chấm công nào trong 30 ngày trước → có thể là người không chấm công */
  noCheckIn30d: boolean;
  /** Trạng thái nhật ký của ngày đó (đã gửi rồi thì không gửi lại) */
  logStatus: string | null;
}

export interface AlertDayResult {
  date: string;
  weekday: string;
  /** Không phải ngày làm việc → không xét */
  skipReason: "sunday" | "holiday" | null;
  holidayName: string | null;
  stats: {
    active: number;
    exempt: number;
    checkedIn: number;
    onLeave: number;
    missing: number;
  };
  candidates: AlertCandidate[];
}

/** Khoảng [phút bắt đầu, phút kết thúc) giờ VN mà đơn nghỉ phủ trong ngày `key` */
export function leaveIntervals(
  key: string,
  r: {
    startDate: Date;
    endDate: Date;
    days: { date: Date; session: "FULL" | "AM" | "PM"; startTime: string | null; endTime: string | null }[];
  },
): [number, number][] {
  if (r.days.length > 0)
    return r.days
      .filter((d) => keyOf(d.date) === key)
      .map((d) => {
        const t = dayTimes(d);
        return [toMinutes(t.start), toMinutes(t.end)];
      });
  // Đơn cũ không có dòng ngày: khoảng liên tục startDate → endDate (UTC → giờ VN)
  const s = dayjs(r.startDate).tz(ALERT_TZ);
  const e = dayjs(r.endDate).tz(ALERT_TZ);
  const sKey = s.format("YYYY-MM-DD");
  const eKey = e.format("YYYY-MM-DD");
  if (key < sKey || key > eKey) return [];
  const from = key === sKey ? s.hour() * 60 + s.minute() : 0;
  const to = key === eKey ? e.hour() * 60 + e.minute() : 24 * 60;
  return [[from, to]];
}

/**
 * Đơn nghỉ phủ giờ vào ca: khoảng nghỉ giao với [08:00, 08:30]
 * (nghỉ cả ngày / buổi sáng / đi trễ có phép). Nghỉ buổi chiều → vẫn phải chấm công sáng.
 */
const coversShiftStart = (ivs: [number, number][]) => {
  const a = toMinutes(SHIFT_START);
  const b = toMinutes(CHECK_TIME);
  return ivs.some(([s, e]) => s <= b && e > a);
};

export async function computeAlertDay(key: string): Promise<AlertDayResult> {
  const day = dayjs.tz(key, ALERT_TZ);
  const weekday = WEEKDAYS[day.day()];
  const date = dbDate(key);

  const holiday = await prisma.holiday.findUnique({ where: { date } });
  const base: AlertDayResult = {
    date: key,
    weekday,
    skipReason: day.day() === 0 ? "sunday" : holiday ? "holiday" : null,
    holidayName: holiday?.name ?? null,
    stats: { active: 0, exempt: 0, checkedIn: 0, onLeave: 0, missing: 0 },
    candidates: [],
  };

  const [employees, exempts, attendance] = await Promise.all([
    prisma.employee.findMany({
      where: { isActive: true },
      select: {
        id: true,
        employeeCode: true,
        name: true,
        brand: true,
        contactInfo: { select: { email: true } },
        workInfo: { select: { joinedTBD: true, department: { select: { name: true } } } },
        manager: {
          select: { id: true, name: true, isActive: true, contactInfo: { select: { email: true } } },
        },
      },
    }),
    prisma.attendanceAlertExempt.findMany({ select: { employeeId: true } }),
    prisma.attendance.findMany({
      where: { date, checkInTime: { not: null } },
      select: { employeeId: true },
    }),
  ]);

  const exemptIds = new Set(exempts.map((e) => e.employeeId));
  const checkedIn = new Set(attendance.map((a) => a.employeeId));
  // Người chưa vào làm (ngày nhận việc sau ngày xét) thì bỏ qua
  const working = employees.filter((e) => {
    const joined = e.workInfo?.joinedTBD;
    return !joined || dayjs(joined).tz(ALERT_TZ).format("YYYY-MM-DD") <= key;
  });
  base.stats.active = working.length;
  base.stats.exempt = working.filter((e) => exemptIds.has(e.id)).length;
  base.stats.checkedIn = working.filter((e) => checkedIn.has(e.id)).length;

  const pending = working.filter((e) => !exemptIds.has(e.id) && !checkedIn.has(e.id));
  if (pending.length === 0) return base;
  const ids = pending.map((e) => e.id);

  // Đơn nghỉ ĐÃ DUYỆT chạm ngày xét (đơn rút / từ chối / chờ duyệt không tính)
  const dayStart = dayjs.tz(`${key} 00:00`, ALERT_TZ).toDate();
  const dayEnd = dayjs.tz(`${key} 23:59:59`, ALERT_TZ).toDate();
  const [leaves, logs, recent] = await Promise.all([
    prisma.leaveRequest.findMany({
      where: {
        employeeId: { in: ids },
        status: "approved",
        OR: [
          { days: { some: { date } } },
          { days: { none: {} }, startDate: { lte: dayEnd }, endDate: { gte: dayStart } },
        ],
      },
      select: {
        employeeId: true,
        startDate: true,
        endDate: true,
        days: { select: { date: true, session: true, startTime: true, endTime: true } },
      },
    }),
    prisma.attendanceAlertLog.findMany({
      where: { date, employeeId: { in: ids } },
      select: { employeeId: true, status: true },
    }),
    prisma.attendance.groupBy({
      by: ["employeeId"],
      where: {
        employeeId: { in: ids },
        checkInTime: { not: null },
        date: { gte: dbDate(day.subtract(30, "day").format("YYYY-MM-DD")), lt: date },
      },
      _count: { _all: true },
    }),
  ]);

  const onLeave = new Set<number>();
  for (const l of leaves)
    if (coversShiftStart(leaveIntervals(key, l))) onLeave.add(l.employeeId);
  const logBy = new Map(logs.map((l) => [l.employeeId, l.status]));
  const recentIds = new Set(recent.map((r) => r.employeeId));

  base.stats.onLeave = onLeave.size;
  base.candidates = pending
    .filter((e) => !onLeave.has(e.id))
    .map((e) => ({
      employeeId: e.id,
      employeeCode: e.employeeCode,
      name: e.name,
      brand: e.brand ?? null,
      department: e.workInfo?.department?.name ?? null,
      email: e.contactInfo?.email?.trim() || null,
      manager:
        e.manager && e.manager.isActive
          ? {
              id: e.manager.id,
              name: e.manager.name,
              email: e.manager.contactInfo?.email?.trim() || null,
            }
          : null,
      noCheckIn30d: !recentIds.has(e.id),
      logStatus: logBy.get(e.id) ?? null,
    }))
    .sort(
      (a, b) =>
        (a.department ?? "~").localeCompare(b.department ?? "~", "vi") ||
        a.name.localeCompare(b.name, "vi"),
    );
  base.stats.missing = base.candidates.length;
  return base;
}

// ───────────────────────── Gửi ─────────────────────────

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const appUrl = () =>
  (process.env.NEXT_PUBLIC_APP_URL || "https://hrm.toyotabinhduong.com.vn").replace(/\/+$/, "");

export function buildAlertEmail(c: AlertCandidate, key: string, weekday: string) {
  const dateText = `${weekday}, ${fmtVnDate(key)}`;
  const subject = `[HRM] Chưa có chấm công vào ngày ${fmtVnDate(key)} – ${c.name}`;
  const row = (label: string, value: string) => `
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;color:#64748b;white-space:nowrap;vertical-align:top;">${label}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;color:#0f172a;font-weight:600;">${value}</td>
      </tr>`;
  const html = `<!DOCTYPE html>
<html lang="vi"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:600px;margin:0 auto;padding:16px;">
    <div style="background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0;">
      <div style="background:#ff511a;color:#ffffff;padding:16px 20px;">
        <div style="font-size:12px;opacity:.9;letter-spacing:.04em;text-transform:uppercase;">Thông báo chấm công</div>
        <div style="font-size:19px;font-weight:700;margin-top:4px;">Chưa có chấm công vào</div>
      </div>
      <div style="padding:20px;font-size:14px;line-height:1.6;color:#334155;">
        <p style="margin:0 0 12px;">Chào <b>${esc(c.name)}</b>,</p>
        <p style="margin:0 0 16px;">
          Tính đến <b>${CHECK_TIME}</b> ngày <b>${dateText}</b>, hệ thống chưa ghi nhận
          <b>giờ vào</b> trên máy chấm công của bạn và không có đơn nghỉ phép đã duyệt cho giờ vào ca (${SHIFT_START}).
        </p>
        <table role="presentation" style="width:100%;border-collapse:collapse;font-size:14px;background:#f8fafc;border-radius:10px;">
          ${row("Nhân viên", `${esc(c.name)} (${esc(c.employeeCode)})`)}
          ${c.department ? row("Phòng ban", esc(c.department)) : ""}
          ${row("Ngày", dateText)}
          ${c.manager ? row("Quản lý trực tiếp", esc(c.manager.name)) : ""}
        </table>
        <p style="margin:16px 0 8px;">Nếu bạn <b>quên chấm công, đi công tác, làm việc bên ngoài hoặc nghỉ</b>,
          vui lòng tạo phiếu yêu cầu / đơn nghỉ trên HRM và báo cho quản lý trực tiếp.</p>
        <p style="margin:0 0 8px;color:#64748b;font-size:13px;">Nếu bạn đã chấm công sau ${CHECK_TIME} thì có thể bỏ qua email này.</p>
        <div style="text-align:center;margin:20px 0 4px;">
          <a href="${appUrl()}/dashboard/request" style="display:inline-block;background:#ff511a;color:#ffffff;text-decoration:none;font-weight:700;padding:11px 22px;border-radius:10px;">Mở HRM</a>
        </div>
      </div>
      <div style="padding:14px 20px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;line-height:1.6;color:#94a3b8;text-align:center;">
        Email tự động từ hệ thống quản lý nhân sự (HRM) – vui lòng không phản hồi.<br/>
        CÔNG TY CỔ PHẦN TOYOTA BÌNH DƯƠNG
      </div>
    </div>
  </div>
</body></html>`;
  return { subject, html };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Giành dòng nhật ký (employee, ngày) để gửi; ai đã gửi / đang gửi thì bỏ qua */
async function claimLog(employeeId: number, date: Date) {
  try {
    await prisma.attendanceAlertLog.create({ data: { employeeId, date, status: "sending" } });
    return true;
  } catch (e) {
    if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
    // Lần trước gửi lỗi → được gửi lại
    const r = await prisma.attendanceAlertLog.updateMany({
      where: { employeeId, date, status: "failed" },
      data: { status: "sending", error: null },
    });
    return r.count === 1;
  }
}

export interface RunOptions {
  date?: string;
  /** Chỉ trả danh sách, không gửi mail, không ghi nhật ký */
  dryRun?: boolean;
  /** Bỏ qua công tắc tắt, bộ lọc an toàn và giới hạn ngày */
  force?: boolean;
  /** Gửi tất cả về địa chỉ này thay vì người thật (chạy thử) — không ghi nhật ký */
  testTo?: string;
  /** Giới hạn số email (chạy thử) */
  limit?: number;
}

export interface RunResult extends AlertDayResult {
  dryRun: boolean;
  enabled: boolean;
  /** Lý do không gửi (khi không phải dry-run) */
  blocked: string | null;
  /** Tỉ lệ người sẽ nhận email / nhân sự đang làm (0–1) */
  missingRatio: number;
  /** Ngưỡng chốt an toàn (0–1) */
  maxMissingRatio: number;
  sent: number;
  failed: number;
  skipped: number;
  alreadySent: number;
  errors: { employeeCode: string; error: string }[];
}

export async function runAttendanceAlert(opts: RunOptions = {}): Promise<RunResult> {
  const now = vnNow();
  const key = opts.date ?? now.format("YYYY-MM-DD");
  const dryRun = !!opts.dryRun;
  const testTo = opts.testTo?.trim() || null;
  const [day, enabled] = await Promise.all([computeAlertDay(key), isAlertEnabled()]);
  const res: RunResult = {
    ...day,
    dryRun,
    enabled,
    blocked: null,
    missingRatio: day.stats.active > 0 ? day.stats.missing / day.stats.active : 0,
    maxMissingRatio: MAX_MISSING_RATIO,
    sent: 0,
    failed: 0,
    skipped: 0,
    alreadySent: day.candidates.filter((c) => c.logStatus === "sent" || c.logStatus === "sending")
      .length,
    errors: [],
  };

  const todo = day.candidates.filter((c) => c.logStatus !== "sent" && c.logStatus !== "sending");
  const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;

  // ── Các điều kiện chặn gửi ──
  if (day.skipReason === "sunday") res.blocked = "Chủ nhật — không xét";
  else if (day.skipReason === "holiday") res.blocked = `Ngày lễ (${day.holidayName}) — không xét`;
  else if (!opts.force && !testTo && !enabled) res.blocked = "Chức năng đang TẮT";
  else if (key > now.format("YYYY-MM-DD")) res.blocked = "Ngày trong tương lai";
  else if (key === now.format("YYYY-MM-DD") && now.format("HH:mm") < CHECK_TIME)
    res.blocked = `Chưa tới ${CHECK_TIME} — chưa gửi`;
  else if (!opts.force && !testTo && key !== now.format("YYYY-MM-DD"))
    res.blocked = "Chỉ tự gửi cho ngày hôm nay (ngày cũ cần force=1)";
  else if (!opts.force && day.stats.checkedIn === 0)
    res.blocked = "Chưa có ai chấm công ngày này — có thể máy chấm công chưa đồng bộ, không gửi";
  else if (!opts.force && res.missingRatio > MAX_MISSING_RATIO)
    res.blocked = `${day.stats.missing}/${day.stats.active} nhân sự đang làm không có chấm công vào (${pct(
      res.missingRatio,
    )} > ${pct(MAX_MISSING_RATIO)}) — coi như dữ liệu chấm công lỗi (máy chưa đồng bộ?), không gửi mail nào`;

  // Lần chạy gửi thật (không phải xem trước / gửi thử): lưu kết quả cho Admin xem
  const record = () =>
    dryRun || testTo
      ? Promise.resolve()
      : saveLastResult({
          date: key,
          at: new Date().toISOString(),
          blocked: res.blocked,
          missing: day.stats.missing,
          active: day.stats.active,
          missingRatio: res.missingRatio,
          sent: res.sent,
          failed: res.failed,
          skipped: res.skipped,
        }).catch((err) => console.error("[attendance-alert] lưu kết quả lỗi:", err));

  if (dryRun) return res;
  if (res.blocked) {
    if (!day.skipReason) console.warn(`[attendance-alert] ${key}: KHÔNG gửi — ${res.blocked}`);
    await record();
    return res;
  }

  const list = typeof opts.limit === "number" && opts.limit > 0 ? todo.slice(0, opts.limit) : todo;
  const date = dbDate(key);
  for (const c of list) {
    const to = c.email ? [c.email] : [];
    const cc = c.manager?.email && c.manager.email.toLowerCase() !== c.email?.toLowerCase()
      ? [c.manager.email]
      : [];
    // Nhân viên không có email → gửi cho quản lý
    const finalTo = testTo ? [testTo] : to.length ? to : cc;
    const finalCc = testTo ? [] : to.length ? cc : [];

    if (!testTo && !(await claimLog(c.employeeId, date))) {
      res.alreadySent++;
      continue;
    }
    const writeLog = (data: Prisma.AttendanceAlertLogUpdateManyMutationInput) =>
      testTo
        ? Promise.resolve()
        : prisma.attendanceAlertLog
            .update({ where: { employeeId_date: { employeeId: c.employeeId, date } }, data })
            .then(() => undefined);

    if (!finalTo.length) {
      res.skipped++;
      await writeLog({ status: "skipped", error: "Nhân viên và quản lý đều không có email" });
      continue;
    }
    try {
      const { subject, html } = buildAlertEmail(c, key, day.weekday);
      const r = await sendEmail({
        to: finalTo,
        cc: finalCc.length ? finalCc : undefined,
        subject: testTo ? `[THỬ] ${subject}` : subject,
        html,
        // Gửi thử: luôn gửi dù người thử đã tắt thông báo mail
        force: !!testTo,
        // Chạy thử gửi về hộp thư người thử, không tạo thông báo trong app cho người khác
        push: testTo
          ? false
          : {
              title: `Chưa có chấm công vào ngày ${dayjs(key).format("DD/MM")} – ${c.name}`,
              link: "/dashboard/attendance",
            },
      });
      if (r && "skipped" in r) {
        res.skipped++;
        await writeLog({
          status: "skipped",
          toEmails: finalTo.join(", "),
          ccEmails: finalCc.join(", ") || null,
          error: "Người nhận đã tắt thông báo email",
        });
      } else {
        res.sent++;
        await writeLog({
          status: "sent",
          toEmails: finalTo.join(", "),
          ccEmails: finalCc.join(", ") || null,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.failed++;
      res.errors.push({ employeeCode: c.employeeCode, error: msg });
      await writeLog({ status: "failed", toEmails: finalTo.join(", "), error: msg.slice(0, 2000) });
    }
    await sleep(800); // giãn nhịp tránh Gmail chặn
  }
  await record();
  console.log(
    `[attendance-alert] ${key}: gửi ${res.sent}, lỗi ${res.failed}, bỏ qua ${res.skipped}, đã gửi trước ${res.alreadySent}${testTo ? ` (chạy thử → ${testTo})` : ""}`,
  );
  return res;
}

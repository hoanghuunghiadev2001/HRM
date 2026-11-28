/* eslint-disable @typescript-eslint/no-unused-vars */
// src/app/api/leave/create-requests/route.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { LeaveStatus } from "../../../../../generated/prisma";
import { sendEmail } from "@/lib/mail";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import { FileService } from "@/lib/file-service";
import { getAuthUser } from "@/lib/auth-server";
import customParseFormat from "dayjs/plugin/customParseFormat";
import {
  LEAVE_LABEL,
  LEAVE_TYPES,
  LeaveDayInput,
  LeaveSessionCode,
  SESSION_TIME,
  dayTimes,
  formatPeriod,
  groupLeavePeriods,
  hoursToDays,
  isValidTime,
  sessionFromTime,
  toMinutes,
  workHoursBetween,
} from "@/lib/leave-shared";
import { TZ, dbDateKey, toDbDate } from "@/lib/leave-balance";

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(customParseFormat);

const fmtDay = (key: string) => dayjs(key, "YYYY-MM-DD").format("DD/MM/YYYY");

/** Các khoảng nghỉ (gộp ngày liên tiếp) cho email */
function buildDaysDetail(
  days: {
    date: string;
    session: string;
    startTime?: string | null;
    endTime?: string | null;
    leaveType: string;
    hours?: number;
  }[],
) {
  return groupLeavePeriods(
    days.map((d) => ({
      ...d,
      session: d.session as LeaveSessionCode,
      hours: d.hours ?? 0,
    })),
  )
    .map(
      (p) =>
        `${formatPeriod(p)} · ${p.leaveType} (${LEAVE_LABEL[p.leaveType] ?? ""}) · ${hoursToDays(p.hours)} ngày`,
    )
    .join("<br/>");
}

// async function sendLeaveRequestEmail({
//   to,
//   subject,
//   employeeName,
//   employeeCode,
//   department,
//   position,
//   leaveType,
//   startDate,
//   endDate,
//   totalHours,
//   reason,
//   action = "new",
//   detailUrl = process.env.detailUrlRequest || "#",
// }: {
//   to: string[] | string;
//   subject: string;
//   employeeName: string;
//   employeeCode: string;
//   department: string;
//   position: string;
//   leaveType: string;
//   startDate: string;
//   endDate: string;
//   totalHours: number;
//   reason: string;
//   action?: "new" | "approved" | "rejected";
//   detailUrl?: string;
// }) {
//   const toArr = Array.isArray(to) ? to : [to];

//   let title = "";
//   let message = "";

//   switch (action) {
//     case "new":
//       title = "📌 Đơn nghỉ phép mới";
//       message = `Bạn có đơn nghỉ phép mới cần phê duyệt.`;
//       break;
//     case "approved":
//       title = "✅ Đơn nghỉ phép đã được duyệt";
//       message = `Đơn nghỉ phép của bạn đã được duyệt.`;
//       break;
//     case "rejected":
//       title = "⛔ Đơn nghỉ phép bị từ chối";
//       message = `Đơn nghỉ phép của bạn đã bị từ chối.`;
//       break;
//   }

//   const html = `
//   <div style="font-family: Arial, sans-serif; line-height:1.6; color:#333; max-width:600px; margin:0 auto; padding:20px; border:1px solid #e0e0e0; border-radius:10px; background:#f9f9f9;">
//     <h2 style="color:#2a8af6; margin-bottom:10px;">${title}</h2>
//     <p style="font-size:14px; margin-bottom:20px;">${message}</p>

//     <table style="width:100%; border-collapse:collapse; margin-bottom:20px;">
//       <tr>
//         <td style="font-weight:bold; padding:6px 8px; border:1px solid #ddd;">Nhân viên</td>
//         <td style="padding:6px 8px; border:1px solid #ddd;">${employeeName} (${employeeCode})</td>
//       </tr>
//       <tr>
//         <td style="font-weight:bold; padding:6px 8px; border:1px solid #ddd;">Bộ phận</td>
//         <td style="padding:6px 8px; border:1px solid #ddd;">${department}</td>
//       </tr>
//       <tr>
//         <td style="font-weight:bold; padding:6px 8px; border:1px solid #ddd;">Chức vụ</td>
//         <td style="padding:6px 8px; border:1px solid #ddd;">${position}</td>
//       </tr>
//       <tr>
//         <td style="font-weight:bold; padding:6px 8px; border:1px solid #ddd;">Loại phép</td>
//         <td style="padding:6px 8px; border:1px solid #ddd;">${leaveType}</td>
//       </tr>
//       <tr>
//         <td style="font-weight:bold; padding:6px 8px; border:1px solid #ddd;">Thời gian</td>
//         <td style="padding:6px 8px; border:1px solid #ddd;">${startDate} - ${endDate}</td>
//       </tr>
//       <tr>
//         <td style="font-weight:bold; padding:6px 8px; border:1px solid #ddd;">Tổng giờ</td>
//         <td style="padding:6px 8px; border:1px solid #ddd;">${totalHours} tiếng</td>
//       </tr>
//       <tr>
//         <td style="font-weight:bold; padding:6px 8px; border:1px solid #ddd;">Lý do</td>
//         <td style="padding:6px 8px; border:1px solid #ddd;">${
//           reason || "Không có"
//         }</td>
//       </tr>
//     </table>

//     <div style="text-align:center; margin-top:20px;">
//       <a href="${detailUrl}" style="background:#2a8af6; color:#fff; text-decoration:none; padding:12px 24px; border-radius:6px; font-weight:bold; display:inline-block;">Xem chi tiết</a>
//     </div>

//     <p style="font-size:12px; color:#999; margin-top:20px;">Đây là email tự động từ hệ thống HRM, vui lòng không trả lời trực tiếp.</p>
//   </div>
//   `;

//   await sendEmail({ to: toArr, subject, html });
// }

async function sendLeaveRequestEmail({
  to,
  subject,
  employeeName,
  employeeCode,
  department,
  position,
  leaveType,
  startDate,
  endDate,
  totalHours,
  reason,
  action = "new",
  detailUrl = process.env.detailUrlRequest || "#",
  daysDetail,
}: {
  to: string[] | string;
  subject: string;
  employeeName: string;
  employeeCode: string;
  department: string;
  position: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  totalHours: number;
  reason: string;
  action?: "new" | "approved" | "rejected";
  detailUrl?: string;
  daysDetail?: string;
}) {
  const toArr = Array.isArray(to) ? to : [to];

  // Cấu hình màu sắc và icon theo trạng thái
  const config = {
    new: {
      title: "Đơn Nghỉ Phép Mới",
      message: "Một yêu cầu nghỉ phép mới đang chờ bạn phê duyệt.",
      color: "#2563eb", // Blue
      icon: "📑",
    },
    approved: {
      title: "Đơn Nghỉ Phép Đã Duyệt",
      message: "Tin vui! Yêu cầu nghỉ phép của bạn đã được phê duyệt.",
      color: "#059669", // Green
      icon: "✅",
    },
    rejected: {
      title: "Đơn Nghỉ Phép Bị Từ Chối",
      message: "Rất tiếc, yêu cầu nghỉ phép của bạn không được chấp thuận.",
      color: "#dc2626", // Red
      icon: "❌",
    },
  }[action];

  const html = `
  <div style="background-color: #f3f4f6; padding: 40px 10px; font-family: 'Segoe UI', Helvetica, Arial, sans-serif;">
    <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">
      
      <div style="background-color: ${config.color}; padding: 30px; text-align: center;">
        <div style="background: rgba(255,255,255,0.2); width: 60px; height: 60px; line-height: 60px; border-radius: 50%; margin: 0 auto 15px; font-size: 30px;">
          ${config.icon}
        </div>
        <h2 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 700; letter-spacing: 0.5px;">
          ${config.title}
        </h2>
      </div>

      <div style="padding: 30px;">
        <p style="color: #4b5563; font-size: 16px; margin-bottom: 25px; text-align: center;">
          ${config.message}
        </p>

        <div style="background-color: #f8fafc; border-radius: 12px; padding: 20px; border: 1px solid #e2e8f0;">
          <div style="display: flex; margin-bottom: 12px; border-bottom: 1px dashed #e2e8f0; padding-bottom: 12px;">
            <div style="color: #64748b; width: 120px; font-size: 14px; font-weight: 600;">Nhân viên:</div>
            <div style="color: #1e293b; font-size: 14px; font-weight: 700;">${employeeName} <span style="color: #94a3b8; font-weight: 400;">(#${employeeCode})</span></div>
          </div>

          <div style="display: flex; margin-bottom: 12px; border-bottom: 1px dashed #e2e8f0; padding-bottom: 12px;">
            <div style="color: #64748b; width: 120px; font-size: 14px; font-weight: 600;">Phòng ban:</div>
            <div style="color: #1e293b; font-size: 14px;">${department} - ${position}</div>
          </div>

          <div style="display: flex; margin-bottom: 12px; border-bottom: 1px dashed #e2e8f0; padding-bottom: 12px;">
            <div style="color: #64748b; width: 120px; font-size: 14px; font-weight: 600;">Loại phép:</div>
            <div style="color: #1e293b; font-size: 14px;"><span style="background: #dbeafe; color: #1e40af; padding: 2px 8px; border-radius: 4px; font-size: 12px; font-weight: 700;">${leaveType}</span></div>
          </div>

          <div style="display: flex; margin-bottom: 12px; border-bottom: 1px dashed #e2e8f0; padding-bottom: 12px;">
            <div style="color: #64748b; width: 120px; font-size: 14px; font-weight: 600;">Thời gian:</div>
            <div style="color: #1e293b; font-size: 14px;">${startDate} → ${endDate} <br/> <strong style="color: ${config.color};">(${totalHours} giờ)</strong></div>
          </div>

          ${
            daysDetail
              ? `<div style="display: flex; margin-bottom: 12px; border-bottom: 1px dashed #e2e8f0; padding-bottom: 12px;">
            <div style="color: #64748b; width: 120px; font-size: 14px; font-weight: 600;">Chi tiết ngày:</div>
            <div style="color: #1e293b; font-size: 14px;">${daysDetail}</div>
          </div>`
              : ""
          }

          <div style="display: flex;">
            <div style="color: #64748b; width: 120px; font-size: 14px; font-weight: 600;">Lý do:</div>
            <div style="color: #1e293b; font-size: 14px; font-style: italic;">"${reason || "Không có nội dung đi kèm"}"</div>
          </div>
        </div>

        <div style="text-align: center; margin-top: 35px;">
          <a href="${detailUrl}" style="background-color: ${config.color}; color: #ffffff; padding: 14px 35px; text-decoration: none; border-radius: 8px; font-weight: 700; font-size: 15px; display: inline-block; box-shadow: 0 4px 10px rgba(0,0,0,0.1);">
            Xem chi tiết đơn này
          </a>
        </div>
      </div>

      <div style="background-color: #f9fafb; padding: 20px; text-align: center; border-top: 1px solid #f1f5f9;">
        <p style="margin: 0; color: #94a3b8; font-size: 12px;">
          Đây là thông báo tự động từ hệ thống Quản trị Nhân sự.<br>
          Vui lòng không phản hồi email này.
        </p>
      </div>
    </div>
  </div>
  `;

  await sendEmail({ to: toArr, subject, html });
}

/**
 * POST - Tạo đơn nghỉ phép (nhận FormData: "data" = JSON string, optional "handoverFile")
 */
export async function POST(req: Request) {
  try {
    const user = await getAuthUser();

    if (!user) {
      return NextResponse.json(
        { error: "Phiên đăng nhập hết hạn hoặc không hợp lệ" },
        { status: 401 },
      );
    }

    // 2. Lấy ID từ user đã được verify
    const employeeId = user.id;
    // parse FormData
    const form = await req.formData();

    // Expect "data" contains JSON string like: JSON.stringify({ payload: {...} })
    const dataRaw = form.get("data");
    if (!dataRaw) {
      return NextResponse.json(
        { error: "Missing data payload" },
        { status: 400 },
      );
    }

    let parsed: any;
    try {
      parsed = JSON.parse(String(dataRaw));
    } catch (e) {
      // sometimes frontend may send JSON directly as stringified payload without wrapper
      try {
        parsed = JSON.parse(String(dataRaw).replace(/^\-+/, ""));
      } catch (err) {
        console.error("Failed to parse data field:", String(dataRaw));
        return NextResponse.json(
          { error: "Invalid data payload" },
          { status: 400 },
        );
      }
    }

    const payload = parsed.payload ?? parsed; // support both { payload: {...} } and raw payload
    const { reason, approverIds } = payload;

    if (!employeeId || !approverIds?.length) {
      return NextResponse.json(
        { error: "Vui lòng chọn người duyệt." },
        { status: 400 },
      );
    }

    // ===== Chuẩn hoá danh sách ngày nghỉ =====
    const rawDays: LeaveDayInput[] = Array.isArray(payload.days)
      ? payload.days
      : [];
    if (rawDays.length === 0) {
      return NextResponse.json(
        { error: "Vui lòng chọn ít nhất 1 ngày nghỉ." },
        { status: 400 },
      );
    }
    if (rawDays.length > 120) {
      return NextResponse.json(
        { error: "Một đơn tối đa 120 ngày nghỉ." },
        { status: 400 },
      );
    }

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
      ) {
        return NextResponse.json(
          { error: `Ngày nghỉ không hợp lệ: ${d.date}` },
          { status: 400 },
        );
      }
      if (
        !isValidTime(d.startTime) ||
        !isValidTime(d.endTime) ||
        toMinutes(d.startTime) >= toMinutes(d.endTime)
      ) {
        return NextResponse.json(
          { error: `Giờ nghỉ ngày ${fmtDay(d.date)} không hợp lệ.` },
          { status: 400 },
        );
      }
      if (workHoursBetween(d.startTime, d.endTime) <= 0) {
        return NextResponse.json(
          {
            error: `Khoảng ${d.startTime}–${d.endTime} ngày ${fmtDay(d.date)} không nằm trong giờ làm việc.`,
          },
          { status: 400 },
        );
      }
      if (!(LEAVE_TYPES as readonly string[]).includes(d.leaveType)) {
        return NextResponse.json(
          { error: `Loại phép không hợp lệ (${fmtDay(d.date)}).` },
          { status: 400 },
        );
      }
    }

    // Các khoảng giờ trong cùng 1 ngày không được chồng nhau
    for (let i = 1; i < days.length; i++) {
      const prev = days[i - 1];
      const cur = days[i];
      if (
        prev.date === cur.date &&
        toMinutes(cur.startTime) < toMinutes(prev.endTime)
      ) {
        return NextResponse.json(
          { error: `Ngày ${fmtDay(cur.date)} có các khoảng giờ bị chồng nhau.` },
          { status: 400 },
        );
      }
    }

    const dayRows = days.map((d) => ({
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

    // Loại phép chính của đơn = loại có nhiều giờ nhất (dùng cho báo cáo cũ)
    const hoursByType: Record<string, number> = {};
    dayRows.forEach(
      (d) =>
        (hoursByType[d.leaveType] = (hoursByType[d.leaveType] ?? 0) + d.hours),
    );
    const leaveType = Object.entries(hoursByType).sort(
      (a, b) => b[1] - a[1],
    )[0][0];

    // ===== Kiểm tra trùng giờ với đơn đang chờ / đã duyệt =====
    const existing = await prisma.leaveRequest.findMany({
      where: {
        employeeId,
        status: { in: [LeaveStatus.pending, LeaveStatus.approved] },
        startDate: { lte: end },
        endDate: { gte: start },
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
      for (const d of dayRows) {
        const a1 = toMinutes(d.startTime);
        const b1 = toMinutes(d.endTime);
        const clash = (exIntervals.get(d.date) ?? []).some(
          ([a2, b2]) => a1 < b2 && a2 < b1,
        );
        if (clash) {
          return NextResponse.json(
            {
              error: `Ngày ${fmtDay(d.date)} (${d.startTime}–${d.endTime}) trùng với đơn nghỉ #${ex.id} (đang chờ hoặc đã duyệt).`,
            },
            { status: 400 },
          );
        }
      }
    }

    // Không giới hạn số ngày nghỉ: phép năm chỉ dùng để thống kê / hiển thị còn lại

    // Optional file handling
    const fileField = form.get("handoverFile") as File | null;
    let handoverFileId: number | null = null;

    if (fileField && (fileField as unknown as any).size > 0) {
      // validate file via service if available
      if (FileService && typeof FileService.validateFile === "function") {
        const { valid, error } = await FileService.validateFile(fileField);
        if (!valid) {
          return NextResponse.json(
            { error: error || "File không hợp lệ" },
            { status: 400 },
          );
        }
      }

      if (FileService && typeof FileService.uploadFile === "function") {
        // upload via your FileService (should return { fileId })
        const { fileId } = await FileService.uploadFile(fileField);
        handoverFileId = fileId ?? null;
      } else {
        // fallback: store directly in prisma.files (if your File model supports Bytes)
        try {
          const buffer = Buffer.from(await (fileField as any).arrayBuffer());
          const created = await prisma.file.create({
            data: {
              filename: (fileField as any).name || "uploaded",
              mimeType: (fileField as any).type || "application/octet-stream",
              fileSize: buffer.length,
              data: buffer,
            },
          });
          handoverFileId = created.id;
        } catch (err) {
          console.error("Fallback file save failed:", err);
          return NextResponse.json({ error: "Lỗi lưu file" }, { status: 500 });
        }
      }
    }

    // find workInfo for employee
    const workInfo = await prisma.workInfo.findUnique({
      where: { employeeId },
      include: { department: true, position: true, employee: true },
    });

    if (!workInfo) {
      return NextResponse.json(
        { error: "Không tìm thấy thông tin nhân viên." },
        { status: 404 },
      );
    }

    // create leave request
    const leaveRequest = await prisma.leaveRequest.create({
      data: {
        employeeId,
        startDate: start,
        endDate: end,
        totalHours,
        leaveType: leaveType as any,
        reason,
        status: LeaveStatus.pending,
        handoverFileId: handoverFileId,
        days: {
          create: dayRows.map((d) => ({
            date: toDbDate(d.date),
            session: d.session,
            startTime: d.startTime,
            endTime: d.endTime,
            leaveType: d.leaveType as any,
            hours: d.hours,
          })),
        },
      },
    });

    // create approval steps
    const createdSteps: any[] = [];
    for (let i = 0; i < approverIds.length; i++) {
      const approverId = approverIds[i];
      const step = await prisma.leaveApprovalStep.create({
        data: {
          leaveRequestId: leaveRequest.id,
          level: i + 1,
          status: LeaveStatus.pending,
          approvers: {
            create: { approverId, status: LeaveStatus.pending },
          },
        },
        include: { approvers: true },
      });
      createdSteps.push(step);
    }

    // send mail to first approver (if exists)
    const firstStep = createdSteps[0];
    if (firstStep?.approvers?.[0]) {
      const firstApproverId = firstStep.approvers[0].approverId;
      const firstApprover = await prisma.employee.findUnique({
        where: { id: firstApproverId },
        include: { contactInfo: true },
      });
      if (firstApprover?.contactInfo?.email) {
        await sendLeaveRequestEmail({
          to: firstApprover.contactInfo.email,
          subject: `[Thông báo] Đơn nghỉ phép mới từ ${workInfo.employee?.name}`,
          employeeName: workInfo.employee?.name,
          employeeCode: workInfo.employee?.employeeCode,
          department: workInfo.department?.name || "",
          position: workInfo.position?.name || "",
          leaveType,
          startDate: dayjs(start)
            .tz("Asia/Ho_Chi_Minh")
            .format("DD/MM/YYYY HH:mm"),
          endDate: dayjs(end).tz("Asia/Ho_Chi_Minh").format("DD/MM/YYYY HH:mm"),
          totalHours,
          reason: reason || "",
          action: "new",
          daysDetail: buildDaysDetail(dayRows),
          detailUrl: (process.env.detailUrlRequest || "") + "/allRequests",
        });
      }
    }

    return NextResponse.json({
      message: "Tạo đơn nghỉ phép thành công",
      leaveRequest,
      approvalSteps: createdSteps,
      handoverFileId,
    });
  } catch (error: any) {
    console.error("Create leave request error:", error);
    return NextResponse.json({ error: "Lỗi server" }, { status: 500 });
  }
}
export async function PUT(req: Request) {
  try {
    const user = await getAuthUser();
    if (!user) {
      return NextResponse.json(
        { error: "Phiên đăng nhập hết hạn hoặc không hợp lệ" },
        { status: 401 },
      );
    }

    const { stepId, approverId, decision, comment } = await req.json();

    // 1️⃣ Cập nhật trạng thái người duyệt hiện tại
    await prisma.leaveApprovalStepApprover.updateMany({
      where: { leaveApprovalStepId: stepId, approverId },
      data: { status: decision as LeaveStatus, approvedAt: new Date() },
    });

    // 2️⃣ Lấy step hiện tại
    const step = await prisma.leaveApprovalStep.findUnique({
      where: { id: stepId },
      include: {
        approvers: true,
        leaveRequest: { include: { days: { orderBy: { date: "asc" } } } },
      },
    });

    if (!step)
      return NextResponse.json(
        { error: "Không tìm thấy step." },
        { status: 404 },
      );

    const leaveRequest = step.leaveRequest;
    const daysDetail = leaveRequest.days.length
      ? buildDaysDetail(
          leaveRequest.days.map((d) => ({
            date: dbDateKey(d.date),
            session: d.session,
            startTime: d.startTime,
            endTime: d.endTime,
            leaveType: d.leaveType,
            hours: d.hours,
          })),
        )
      : undefined;

    const employee = await prisma.employee.findUnique({
      where: { id: leaveRequest.employeeId },
      include: {
        contactInfo: true,
        workInfo: { include: { department: true, position: true } },
      },
    });

    // =====================================================
    // 🔴 CASE 1: Nếu bị TỪ CHỐI
    // =====================================================
    if (decision === LeaveStatus.rejected) {
      // Gộp comment vào reason hiện tại
      const newReason = leaveRequest.reason
        ? `${leaveRequest.reason}\n\n---\nLý do từ chối: ${
            comment || "Không có"
          }`
        : `Lý do từ chối: ${comment || "Không có"}`;

      // Cập nhật step và leaveRequest sang trạng thái "rejected"
      await prisma.leaveApprovalStep.update({
        where: { id: step.id },
        data: { status: LeaveStatus.rejected, approvedAt: new Date() },
      });

      await prisma.leaveRequest.update({
        where: { id: leaveRequest.id },
        data: {
          status: LeaveStatus.rejected,
          approvedAt: new Date(),
          reason: newReason,
        },
      });

      // Gửi email thông báo từ chối

      if (employee?.contactInfo?.email) {
        await sendLeaveRequestEmail({
          to: [employee.contactInfo.email],
          subject: "Đơn nghỉ phép bị từ chối",
          employeeName: employee.name,
          employeeCode: employee.employeeCode,
          department: employee.workInfo?.department?.name || "",
          position: employee.workInfo?.position?.name || "",
          leaveType: leaveRequest.leaveType,
          startDate: dayjs(leaveRequest.startDate)
            .tz("Asia/Ho_Chi_Minh")
            .format("DD/MM/YYYY HH:mm"),
          endDate: dayjs(leaveRequest.endDate)
            .tz("Asia/Ho_Chi_Minh")
            .format("DD/MM/YYYY HH:mm"),
          totalHours: leaveRequest.totalHours ?? 0,
          reason: newReason,
          action: "rejected",
          daysDetail,
          detailUrl: process.env.detailUrlRequest + "/request",
        });
      }

      return NextResponse.json({ message: "Đơn đã bị từ chối." });
    }

    // =====================================================
    // 🟢 CASE 2: Nếu ĐƯỢC DUYỆT
    // =====================================================
    await prisma.leaveApprovalStep.update({
      where: { id: step.id },
      data: { status: LeaveStatus.approved, approvedAt: new Date() },
    });

    // 3️⃣ Tìm step kế tiếp (nếu có)
    const nextStep = await prisma.leaveApprovalStep.findFirst({
      where: { leaveRequestId: leaveRequest.id, level: step.level + 1 },
      include: {
        approvers: {
          include: { approver: { include: { contactInfo: true } } },
        },
      },
    });

    // =====================================================
    // 🟡 Có step kế tiếp → chuyển trạng thái "pending" và gửi mail
    // =====================================================
    if (nextStep) {
      await prisma.leaveApprovalStep.update({
        where: { id: nextStep.id },
        data: { status: LeaveStatus.pending },
      });

      const nextApprover = nextStep.approvers[0]?.approver;
      if (nextApprover?.contactInfo?.email) {
        await sendLeaveRequestEmail({
          to: [nextApprover.contactInfo.email],
          subject: "Đơn nghỉ phép cần phê duyệt",
          employeeName: employee?.name.toString() ?? "",
          employeeCode: employee?.employeeCode ?? "",
          department: employee?.workInfo?.department?.name || "",
          position: employee?.workInfo?.position?.name || "",
          leaveType: leaveRequest.leaveType,
          startDate: dayjs(leaveRequest.startDate)
            .tz("Asia/Ho_Chi_Minh")
            .format("DD/MM/YYYY HH:mm"),
          endDate: dayjs(leaveRequest.endDate)
            .tz("Asia/Ho_Chi_Minh")
            .format("DD/MM/YYYY HH:mm"),
          totalHours: leaveRequest.totalHours ?? 0,
          reason: leaveRequest.reason || "",
          action: "new",
          daysDetail,
          detailUrl: process.env.detailUrlRequest + "/allRequests",
        });
      }
    }

    // =====================================================
    // 🟢 Nếu KHÔNG còn step nào → đơn được duyệt hoàn toàn
    // =====================================================
    else {
      await prisma.leaveRequest.update({
        where: { id: leaveRequest.id },
        data: { status: LeaveStatus.approved, approvedAt: new Date() },
      });

      if (employee?.contactInfo?.email) {
        await sendLeaveRequestEmail({
          to: [employee.contactInfo.email],
          subject: "Đơn nghỉ phép đã được duyệt",
          employeeName: employee.name,
          employeeCode: employee.employeeCode,
          department: employee.workInfo?.department?.name || "",
          position: employee.workInfo?.position?.name || "",
          leaveType: leaveRequest.leaveType,
          startDate: dayjs(leaveRequest.startDate)
            .tz("Asia/Ho_Chi_Minh")
            .format("DD/MM/YYYY HH:mm"),
          endDate: dayjs(leaveRequest.endDate)
            .tz("Asia/Ho_Chi_Minh")
            .format("DD/MM/YYYY HH:mm"),
          totalHours: leaveRequest.totalHours ?? 0,
          reason: leaveRequest.reason || "",
          action: "approved",
          daysDetail,
          detailUrl: process.env.detailUrlRequest + "/request",
        });
      }
    }

    return NextResponse.json({ message: "Cập nhật quyết định thành công." });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Lỗi server" }, { status: 500 });
  }
}

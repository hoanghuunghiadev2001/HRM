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
  LeaveSessionCode,
  formatPeriod,
  groupLeavePeriods,
  hoursToDays,
} from "@/lib/leave-shared";
import { dbDateKey, toDbDate } from "@/lib/leave-balance";
import { normalizeLeaveDays, findLeaveOverlap } from "@/lib/leave-days-server";

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(customParseFormat);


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
    const norm = normalizeLeaveDays(payload.days);
    if ("error" in norm)
      return NextResponse.json({ error: norm.error }, { status: 400 });
    const { dayRows, totalHours, start, end, leaveType } = norm;

    // ===== Kiểm tra trùng giờ với đơn đang chờ / đã duyệt =====
    const overlap = await findLeaveOverlap(employeeId, norm);
    if (overlap) return NextResponse.json({ error: overlap }, { status: 400 });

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

    // Đơn đã rút / đã xử lý xong thì không duyệt nữa
    const target = await prisma.leaveApprovalStep.findUnique({
      where: { id: stepId },
      select: { leaveRequest: { select: { status: true } } },
    });
    if (!target)
      return NextResponse.json({ error: "Không tìm thấy step." }, { status: 404 });
    if (target.leaveRequest.status !== LeaveStatus.pending)
      return NextResponse.json(
        {
          error:
            target.leaveRequest.status === LeaveStatus.revoked
              ? "Đơn này đã được người tạo rút, không cần duyệt nữa."
              : "Đơn này đã được xử lý xong.",
        },
        { status: 409 },
      );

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

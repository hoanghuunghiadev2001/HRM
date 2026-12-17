/* eslint-disable @typescript-eslint/no-unused-vars */
// /app/api/leave/my-requests/route.ts

import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { prisma } from "@/lib/prisma";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import { sendEmail } from "@/lib/mail";

dayjs.extend(utc);
dayjs.extend(timezone);

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key";

/**
 * Các ngày nghỉ ĐÃ QUA (trước hôm nay, giờ VN, bỏ Chủ nhật) mà nhân viên
 * không có chấm công. Trả về [] nếu chưa đến ngày nghỉ hoặc ngày nào cũng có chấm công.
 */
async function findLeaveDaysWithoutAttendance(
  employeeId: number,
  startVN: dayjs.Dayjs,
  endVN: dayjs.Dayjs,
): Promise<string[]> {
  const today = dayjs().tz("Asia/Ho_Chi_Minh").format("YYYY-MM-DD");
  const days: string[] = [];
  for (
    let d = startVN.startOf("day");
    !d.isAfter(endVN, "day") && d.format("YYYY-MM-DD") < today;
    d = d.add(1, "day")
  ) {
    if (d.day() !== 0) days.push(d.format("YYYY-MM-DD"));
  }
  if (days.length === 0) return [];

  // Attendance.date là @db.Date → so khớp theo chuỗi YYYY-MM-DD (UTC 00:00)
  const rows = await prisma.attendance.findMany({
    where: {
      employeeId,
      date: { in: days.map((s) => new Date(`${s}T00:00:00.000Z`)) },
      OR: [{ checkInTime: { not: null } }, { checkOutTime: { not: null } }],
    },
    select: { date: true },
  });
  const has = new Set(rows.map((r) => r.date.toISOString().slice(0, 10)));
  return days
    .filter((s) => !has.has(s))
    .map((s) => dayjs(s).format("DD/MM/YYYY"));
}

// GET: Lấy danh sách đơn nghỉ phép của chính user
// GET: Lấy danh sách đơn nghỉ phép của chính user
export async function GET(req: NextRequest) {
  try {
    const token = req.cookies.get("token-hrm")?.value;

    if (!token) {
      return NextResponse.json({ message: "Không có token" }, { status: 401 });
    }

    const decoded = jwt.verify(token, JWT_SECRET) as { id: number };

    const leaveRequests = await prisma.leaveRequest.findMany({
      where: { employeeId: decoded.id },
      include: {
        days: { orderBy: [{ date: "asc" }, { startTime: "asc" }] },
        employee: {
          select: {
            id: true,
            name: true,
            employeeCode: true,
            avatar: true,
            workInfo: { select: { department: true, position: true } },
            contactInfo: true,
          },
        },
        approvalSteps: {
          include: {
            approvers: {
              include: {
                approver: {
                  select: {
                    id: true,
                    name: true,
                    employeeCode: true,
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    // 🔹 Build thêm approvalHistory và approversSummary
    const enriched = leaveRequests.map((leave) => {
      const approvalHistory = leave.approvalSteps
        .flatMap((step) =>
          step.approvers.map((a) => ({
            stepId: step.id,
            level: step.level,
            status: step.status,
            approvedAt: step.approvedAt,

            approverId: a.approver?.id,
            name: a.approver?.name,
            employeeCode: a.approver?.employeeCode,
            approverStatus: a.status,
            approverApprovedAt: a.approvedAt,
          })),
        )
        .sort((a, b) => a.level - b.level);

      const approversSummary = approvalHistory
        .map(
          (h) =>
            `${h.name} (${h.employeeCode}) - ${
              h.approverStatus === "approved"
                ? "Đã duyệt"
                : h.approverStatus === "rejected"
                  ? "Từ chối"
                  : h.approverStatus === "revoked"
                    ? "Thu hồi"
                    : "Đang chờ"
            }`,
        )
        .join("; ");

      return {
        ...leave,
        approvalHistory,
        approversSummary,
      };
    });

    return NextResponse.json(enriched, { status: 200 });
  } catch (error) {
    console.error("Lỗi token hoặc truy vấn:", error);
    return NextResponse.json(
      { message: "Token không hợp lệ" },
      { status: 401 },
    );
  }
}

// PUT: Thu hồi đơn nghỉ phép
export async function PUT(req: NextRequest) {
  try {
    const token = req.cookies.get("token-hrm")?.value;

    if (!token) {
      return NextResponse.json({ message: "Không có token" }, { status: 401 });
    }

    const decoded = jwt.verify(token, JWT_SECRET) as {
      id: number;
      role: string;
    };
    const userId = decoded.id;

    const body = await req.json();
    const { leaveRequestId } = body;

    if (!leaveRequestId) {
      return NextResponse.json(
        { message: "Thiếu leaveRequestId" },
        { status: 400 },
      );
    }

    const leave = await prisma.leaveRequest.findUnique({
      where: { id: leaveRequestId },
      include: {
        employee: { select: { id: true, name: true, contactInfo: true } },
        approvalSteps: {
          include: {
            approvers: {
              include: {
                approver: {
                  select: { id: true, name: true, contactInfo: true },
                },
              },
            },
          },
        },
      },
    });

    if (!leave) {
      return NextResponse.json(
        { message: "Không tìm thấy đơn nghỉ phép" },
        { status: 404 },
      );
    }

    const isAdmin = decoded.role === "ADMIN";
    const isOwner = leave.employeeId === userId;
    if (!isOwner && !isAdmin) {
      return NextResponse.json(
        { message: "Bạn không có quyền rút đơn này" },
        { status: 403 },
      );
    }

    // Rút được đơn đang chờ duyệt hoặc đã duyệt
    if (leave.status !== "pending" && leave.status !== "approved") {
      return NextResponse.json(
        { message: "Đơn này đã rút / bị từ chối, không thể rút nữa" },
        { status: 400 },
      );
    }

    const startDate = dayjs.utc(leave.startDate).tz("Asia/Ho_Chi_Minh");

    // Người tạo (không phải Admin): chưa đến ngày nghỉ thì rút tự do.
    // Đã qua ngày nghỉ: mỗi ngày nghỉ đã qua (trừ Chủ nhật) phải có chấm công.
    if (!isAdmin) {
      const missing = await findLeaveDaysWithoutAttendance(
        leave.employeeId,
        startDate,
        dayjs.utc(leave.endDate).tz("Asia/Ho_Chi_Minh"),
      );
      if (missing.length > 0) {
        return NextResponse.json(
          {
            message: `Đã qua ngày nghỉ nhưng không có chấm công ngày ${missing.join(", ")}, không thể rút đơn. Vui lòng liên hệ Admin / người phụ trách phép.`,
          },
          { status: 400 },
        );
      }
    }

    // Chỉ đổi khi trạng thái chưa bị đổi giữa chừng (vd người duyệt vừa bấm duyệt)
    const changed = await prisma.leaveRequest.updateMany({
      where: { id: leaveRequestId, status: leave.status },
      data: { status: "revoked" },
    });
    if (changed.count === 0) {
      return NextResponse.json(
        { message: "Trạng thái đơn vừa thay đổi, vui lòng tải lại trang" },
        { status: 409 },
      );
    }

    // Người liên quan: tất cả người duyệt + người tạo (nếu Admin rút hộ)
    const actor = isOwner
      ? leave.employee?.name || "Nhân viên"
      : (
          await prisma.employee.findUnique({
            where: { id: userId },
            select: { name: true },
          })
        )?.name || "Admin";
    const recipients = [
      ...leave.approvalSteps
        .flatMap((step) => step.approvers)
        .map((a) => a.approver?.contactInfo?.email),
      ...(isOwner ? [] : [leave.employee?.contactInfo?.email]),
    ].filter(Boolean) as string[];

    if (recipients.length > 0) {
      const employeeName = leave.employee?.name || "Nhân viên";
      const startVN = startDate.format("DD/MM/YYYY HH:mm");
      const endVN = dayjs
        .utc(leave.endDate)
        .tz("Asia/Ho_Chi_Minh")
        .format("DD/MM/YYYY HH:mm");
      const wasApproved = leave.status === "approved";

      await sendEmail({
        to: [...new Set(recipients)],
        subject: `Thông báo: Đơn nghỉ phép của ${employeeName} đã được rút`,
        push: {
          title: `${employeeName} đã rút đơn nghỉ phép`,
          body: `${startVN} → ${endVN}${isOwner ? "" : ` · rút bởi ${actor}`}. Không cần duyệt đơn này nữa.`,
          link: "/dashboard/allRequests",
        },
        html: `
    <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
      <h2 style="color: #2F54EB;">Thông báo rút đơn nghỉ phép</h2>
      <p>Xin chào,</p>
      <p>Đơn nghỉ phép của <strong>${employeeName}</strong>${wasApproved ? " (đã duyệt)" : ""} đã được <span style="color: #EB2128; font-weight: bold;">rút</span>${isOwner ? "" : ` bởi <strong>${actor}</strong>`}.</p>
      <table style="border-collapse: collapse; margin-top: 10px;">
        <tr>
          <td style="padding: 6px 12px; font-weight: bold; border: 1px solid #ccc;">Ngày bắt đầu</td>
          <td style="padding: 6px 12px; border: 1px solid #ccc;">${startVN}</td>
        </tr>
        <tr>
          <td style="padding: 6px 12px; font-weight: bold; border: 1px solid #ccc;">Ngày kết thúc</td>
          <td style="padding: 6px 12px; border: 1px solid #ccc;">${endVN}</td>
        </tr>
      </table>
      <p>${wasApproved ? "Vui lòng cập nhật kế hoạch công việc nếu cần." : "Anh/Chị không cần duyệt đơn này nữa."}</p>
      <p style="margin-top: 20px; color: #555; font-size: 0.9em;">Email này được gửi tự động, vui lòng không trả lời.</p>
    </div>
  `,
      });
    }

    return NextResponse.json({
      message: "Đã rút đơn",
      data: { id: leave.id, status: "revoked" },
    });
  } catch (error) {
    console.error("Lỗi khi thu hồi đơn nghỉ phép:", error);
    return NextResponse.json({ message: "Rút đơn thất bại" }, { status: 500 });
  }
}

// app/api/leaveRequests/export/route.ts

import { prisma } from "@/lib/prisma";
import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import { LeaveStatus } from "../../../../../generated/prisma";
import { requireUser, isAdmin } from "@/lib/api-auth";

dayjs.extend(utc);
dayjs.extend(timezone);

const TZ = "Asia/Ho_Chi_Minh";

export async function GET(req: NextRequest) {
  const guard = requireUser(req, isAdmin);
  if (guard instanceof Response) return guard;

  try {
    const { searchParams } = new URL(req.url);
    const month = searchParams.get("month"); // format: YYYY-MM

    if (!month || !/^\d{4}-\d{2}$/.test(month)) {
      return NextResponse.json(
        { message: "Thiếu hoặc sai định dạng month (YYYY-MM)" },
        { status: 400 }
      );
    }

    const startDate = dayjs(`${month}-01`).startOf("month").toDate();
    const endDate = dayjs(`${month}-01`).endOf("month").toDate();

    const leaveRequests = await prisma.leaveRequest.findMany({
      where: {
        status: LeaveStatus.approved,
        OR: [
          {
            startDate: { lte: endDate },
            endDate: { gte: startDate },
          },
        ],
      },
      include: {
        employee: {
          select: {
            name: true,
            employeeCode: true,
            workInfo: {
              select: {
                department: { select: { name: true } },
                position: { select: { name: true } },
              },
            },
          },
        },
        approvalSteps: {
          include: {
            approvers: {
              include: {
                approver: { select: { name: true, employeeCode: true } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    // nhóm theo phòng ban
    const grouped = leaveRequests.reduce((acc, req) => {
      const deptName = req.employee.workInfo?.department?.name || "Khác";
      if (!acc[deptName]) acc[deptName] = [];
      acc[deptName].push(req);
      return acc;
    }, {} as Record<string, typeof leaveRequests>);

    // workbook excel
    const workbook = new ExcelJS.Workbook();

    for (const [deptName, requests] of Object.entries(grouped)) {
      const sheet = workbook.addWorksheet(deptName);

      sheet.columns = [
        { header: "STT", key: "stt", width: 6 },
        { header: "Mã NV", key: "employeeCode", width: 15 },
        { header: "Tên nhân viên", key: "name", width: 25 },
        { header: "Chức vụ", key: "position", width: 20 },
        { header: "Loại phép", key: "leaveType", width: 15 },
        { header: "Từ ngày", key: "startDate", width: 20 },
        { header: "Đến ngày", key: "endDate", width: 20 },
        { header: "Số giờ", key: "totalHours", width: 10 },
        { header: "Lý do", key: "reason", width: 30 },
        { header: "Người phê duyệt", key: "approvedBy", width: 50 },
      ];

      requests.forEach((req, index) => {
        const approvers = req.approvalSteps
          .flatMap((step) =>
            step.approvers.map(
              (a) =>
                `${a.approver.name} (${a.approver.employeeCode})${
                  a.approvedAt
                    ? " - " +
                      dayjs(a.approvedAt).tz(TZ).format("DD/MM/YYYY HH:mm")
                    : ""
                }`
            )
          )
          .join("; ");

        sheet.addRow({
          stt: index + 1,
          employeeCode: req.employee.employeeCode,
          name: req.employee.name,
          position: req.employee.workInfo?.position?.name || "",
          leaveType: req.leaveType,
          startDate: dayjs(req.startDate).tz(TZ).format("DD/MM/YYYY HH:mm"),
          endDate: dayjs(req.endDate).tz(TZ).format("DD/MM/YYYY HH:mm"),
          totalHours: req.totalHours ?? "",
          reason: req.reason ?? "",
          approvedBy: approvers || req.approvedBy || "",
        });
      });

      sheet.getRow(1).eachCell((cell) => {
        cell.font = { bold: true };
        cell.alignment = { horizontal: "center", vertical: "middle" };
      });
    }

    const buffer = await workbook.xlsx.writeBuffer();

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Disposition": `attachment; filename="DonNghi_${month}.xlsx"`,
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
    });
  } catch (error) {
    console.error("Lỗi xuất file Excel:", error);
    return NextResponse.json(
      { message: "Xuất file thất bại", error: String(error) },
      { status: 500 }
    );
  }
}

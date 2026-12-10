import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { requireUser, isAdmin } from "@/lib/api-auth";

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const CACHE_TTL_MS = 60_000; // cache 60s mỗi instance server

let cache: { data: unknown; expires: number } | null = null;

const round1 = (n: number) => Math.round(n * 10) / 10;

// Đếm ngày làm việc (bỏ Chủ nhật, tính thứ 7) — tính theo UTC để không lệch múi giờ
function countWorkingDays(start: Date, end: Date) {
  let count = 0;
  for (let t = start.getTime(); t <= end.getTime(); t += 24 * 60 * 60 * 1000) {
    if (new Date(t).getUTCDay() !== 0) count++;
  }
  return count;
}

async function buildDashboard() {
  // Mốc thời gian theo giờ Việt Nam (dùng UTC làm "lịch" để tránh lệch ngày)
  const nowVN = new Date(Date.now() + VN_OFFSET_MS);
  const y = nowVN.getUTCFullYear();
  const m = nowVN.getUTCMonth();
  const d = nowVN.getUTCDate();

  const startPrev = new Date(Date.UTC(y, m - 1, 1));
  const startCur = new Date(Date.UTC(y, m, 1));
  const startNext = new Date(Date.UTC(y, m + 1, 1));
  const today = new Date(Date.UTC(y, m, d));
  const endPrev = new Date(Date.UTC(y, m, 0)); // ngày cuối tháng trước

  // Chạy song song toàn bộ truy vấn, chỉ dùng count/select thay vì findMany toàn bảng
  const [
    totalEmployees,
    newEmployees,
    newEmployeesPrev,
    attendanceCur,
    attendancePrev,
    pendingLeave,
    totalLeave,
    departments,
    noDepartment,
    recentLeaveRequests,
  ] = await Promise.all([
    prisma.employee.count(),

    prisma.employee.count({
      where: { workInfo: { joinedTeSCC: { gte: startCur, lt: startNext } } },
    }),

    prisma.employee.count({
      where: { workInfo: { joinedTeSCC: { gte: startPrev, lt: startCur } } },
    }),

    prisma.attendance.count({
      where: {
        date: { gte: startCur, lte: today },
        checkInTime: { not: null },
      },
    }),

    prisma.attendance.count({
      where: {
        date: { gte: startPrev, lt: startCur },
        checkInTime: { not: null },
      },
    }),

    prisma.leaveRequest.count({ where: { status: "pending" } }),

    prisma.leaveRequest.count({
      where: { createdAt: { gte: startCur, lt: startNext } },
    }),

    // 1 query lấy luôn số nhân viên theo phòng ban (thay cho groupBy + findMany)
    prisma.department.findMany({
      select: {
        id: true,
        name: true,
        _count: { select: { workInfos: true } },
      },
    }),

    prisma.workInfo.count({ where: { departmentId: null } }),

    // Chỉ lấy field cần thiết — KHÔNG trả password của employee ra client
    prisma.leaveRequest.findMany({
      take: 5,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        employeeId: true,
        leaveType: true,
        startDate: true,
        endDate: true,
        totalHours: true,
        reason: true,
        status: true,
        approvedBy: true,
        approvedAt: true,
        createdAt: true,
        employee: {
          select: { id: true, name: true, employeeCode: true, avatar: true },
        },
      },
    }),
  ]);

  const rate = (actual: number, workingDays: number) => {
    const expected = totalEmployees * workingDays;
    return expected > 0 ? (actual / expected) * 100 : 0;
  };

  const attendanceRate = rate(attendanceCur, countWorkingDays(startCur, today));
  const prevAttendanceRate = rate(
    attendancePrev,
    countWorkingDays(startPrev, endPrev),
  );

  const departmentDistribution = departments
    .map((dep) => ({
      departmentId: dep.id,
      departmentName: dep.name,
      totalEmployees: dep._count.workInfos,
    }))
    .filter((dep) => dep.totalEmployees > 0);

  if (noDepartment > 0) {
    departmentDistribution.push({
      departmentId: null as unknown as number,
      departmentName: "Không xác định",
      totalEmployees: noDepartment,
    });
  }

  return {
    totalEmployees,
    newEmployees,
    newEmployeesChange: newEmployees - newEmployeesPrev,
    attendanceRate: round1(attendanceRate),
    attendanceRateChange: round1(attendanceRate - prevAttendanceRate),
    leaveRequests: { total: totalLeave, pending: pendingLeave },
    departmentDistribution,
    recentLeaveRequests,
  };
}

export async function GET(req: Request) {
  const guard = requireUser(req, isAdmin);
  if (guard instanceof Response) return guard;

  try {
    if (cache && cache.expires > Date.now()) {
      return NextResponse.json(cache.data, {
        headers: { "X-Cache": "HIT" },
      });
    }

    const data = await buildDashboard();
    cache = { data, expires: Date.now() + CACHE_TTL_MS };

    return NextResponse.json(data, {
      headers: {
        "Cache-Control": "private, max-age=30, stale-while-revalidate=60",
        "X-Cache": "MISS",
      },
    });
  } catch (error) {
    console.error("Error fetching dashboard data:", error);
    return NextResponse.json(
      { error: "Failed to fetch dashboard data" },
      { status: 500 },
    );
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "antd";
import {
  Users,
  TrendingUp,
  FileText,
  UserPlus,
  Building2,
  PieChart,
  CalendarCheck,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  Minus,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AttendanceOverview } from "@/components/attendance-overview";
import { EmployeeStatusChart } from "@/components/employee-status-chart";
import { DepartmentDistribution } from "@/components/department-distribution";
import { RecentLeaveRequests } from "@/components/recent-leave-requests";
import LeaveReportPage from "./reportsDetail/leave/page";

/* ---------- Thành phần nhỏ dùng lại ---------- */

// Chip hiển thị mức tăng/giảm so với tháng trước
const Delta = ({ value, suffix = "" }: { value: number; suffix?: string }) => {
  const n = Number(value) || 0;
  const up = n > 0;
  const down = n < 0;
  const Icon = up ? ArrowUp : down ? ArrowDown : Minus;
  const tone = up
    ? "bg-emerald-50 text-emerald-600"
    : down
      ? "bg-red-50 text-red-600"
      : "bg-slate-100 text-slate-500";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone}`}
    >
      <Icon size={12} />
      {up ? "+" : ""}
      {n}
      {suffix}
    </span>
  );
};

const StatCard = ({
  label,
  value,
  icon,
  tone,
  footer,
}: {
  label: string;
  value: React.ReactNode;
  icon: React.ReactNode;
  tone: string; // class cho ô icon
  footer: React.ReactNode;
}) => (
  <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-5">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="text-[13px] font-semibold text-slate-500">{label}</div>
        <div className="mt-1 text-3xl font-bold text-slate-900">{value}</div>
      </div>
      <div
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tone}`}
      >
        {icon}
      </div>
    </div>
    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
      {footer}
    </div>
  </div>
);

const SectionCard = ({
  icon,
  title,
  subtitle,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) => (
  <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-6">
    <div className="mb-4 flex items-center gap-3">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-[#ff511a]">
        {icon}
      </div>
      <div>
        <h3 className="m-0 text-base font-bold text-slate-900 sm:text-lg">
          {title}
        </h3>
        {subtitle && <p className="m-0 text-xs text-slate-500">{subtitle}</p>}
      </div>
    </div>
    {children}
  </div>
);

const DashboardSkeleton = () => (
  <div className="animate-pulse space-y-4 sm:space-y-6">
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {[...Array(4)].map((_, i) => (
        <div key={i} className="h-[132px] rounded-2xl bg-slate-100" />
      ))}
    </div>
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="h-80 rounded-2xl bg-slate-100" />
      <div className="h-80 rounded-2xl bg-slate-100" />
    </div>
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="h-80 rounded-2xl bg-slate-100" />
      <div className="h-80 rounded-2xl bg-slate-100" />
    </div>
  </div>
);

/* ---------- Trang chính ---------- */

export default function DashboardPage() {
  const [dashboardData, setDashboardData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const fetchDashboardData = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await fetch("/api/report/dashboard");
      if (!res.ok) throw new Error("Failed");
      setDashboardData(await res.json());
    } catch (err) {
      console.error("Error fetching dashboard data:", err);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  return (
    <div className="mx-auto w-full max-w-[1200px]">
      <Tabs defaultValue="overview" className="space-y-4 sm:space-y-6">
        {/* Tiêu đề */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="m-0 text-xl font-bold text-slate-900 sm:text-2xl">
              Thống kê
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Tình hình nhân sự, chấm công và nghỉ phép trong tháng
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              icon={<RefreshCw size={14} />}
              onClick={fetchDashboardData}
              loading={loading}
            >
              Làm mới
            </Button>
            <TabsList>
              <TabsTrigger value="overview">Tổng quan</TabsTrigger>
              <TabsTrigger value="leave">Nghỉ phép</TabsTrigger>
            </TabsList>
          </div>
        </div>

        <TabsContent value="overview" className="space-y-4 sm:space-y-6">
          {loading && !dashboardData ? (
            <DashboardSkeleton />
          ) : error && !dashboardData ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-white py-16 text-slate-500">
              <span className="text-sm">Không thể tải dữ liệu thống kê</span>
              <Button type="primary" onClick={fetchDashboardData}>
                Thử lại
              </Button>
            </div>
          ) : (
            <>
              {/* Số liệu nhanh */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                  label="Tổng nhân viên"
                  value={dashboardData?.totalEmployees ?? 0}
                  icon={<Users size={22} />}
                  tone="bg-indigo-50 text-indigo-600"
                  footer={
                    <>
                      <Delta value={dashboardData?.newEmployeesChange} />
                      so với tháng trước
                    </>
                  }
                />
                <StatCard
                  label="Tỷ lệ đi làm"
                  value={`${dashboardData?.attendanceRate ?? 0}%`}
                  icon={<TrendingUp size={22} />}
                  tone="bg-amber-50 text-amber-600"
                  footer={
                    <>
                      <Delta
                        value={dashboardData?.attendanceRateChange}
                        suffix="%"
                      />
                      so với tháng trước
                    </>
                  }
                />
                <StatCard
                  label="Đơn nghỉ phép"
                  value={dashboardData?.leaveRequests?.total ?? 0}
                  icon={<FileText size={22} />}
                  tone="bg-sky-50 text-sky-600"
                  footer={
                    <>
                      <span className="rounded-full bg-orange-50 px-2.5 py-0.5 font-semibold text-[#ff511a]">
                        {dashboardData?.leaveRequests?.pending ?? 0}
                      </span>
                      đang chờ duyệt
                    </>
                  }
                />
                <StatCard
                  label="Nhân viên mới"
                  value={dashboardData?.newEmployees ?? 0}
                  icon={<UserPlus size={22} />}
                  tone="bg-emerald-50 text-emerald-600"
                  footer="Trong tháng này"
                />
              </div>

              {/* Chấm công + phòng ban */}
              <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
                <SectionCard
                  icon={<CalendarCheck size={20} />}
                  title="Chấm công"
                  subtitle="Tổng quan đi làm của nhân viên"
                >
                  <AttendanceOverview />
                </SectionCard>

                <SectionCard
                  icon={<Building2 size={20} />}
                  title="Phòng ban"
                  subtitle="Phân bố nhân viên theo phòng ban"
                >
                  <DepartmentDistribution
                    departmentData={dashboardData?.departmentDistribution}
                  />
                </SectionCard>
              </div>

              {/* Trạng thái + nghỉ phép gần đây */}
              <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
                <SectionCard
                  icon={<PieChart size={20} />}
                  title="Trạng thái nhân viên"
                  subtitle="Phân loại theo tình trạng làm việc"
                >
                  <EmployeeStatusChart
                    statusData={dashboardData?.employeeStatusDistribution}
                  />
                </SectionCard>

                <SectionCard
                  icon={<FileText size={20} />}
                  title="Nghỉ phép gần đây"
                  subtitle="5 đơn mới nhất"
                >
                  <div className="overflow-x-auto">
                    <RecentLeaveRequests
                      leaveRequests={dashboardData?.recentLeaveRequests || []}
                    />
                  </div>
                </SectionCard>
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="leave" className="space-y-4">
          <LeaveReportPage />
        </TabsContent>
      </Tabs>
    </div>
  );
}

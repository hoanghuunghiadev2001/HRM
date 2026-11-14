/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useMemo, useState } from "react";
import { Button, Select, Table, Tag } from "antd";
import {
  CheckCircle2,
  Clock,
  FileText,
  RefreshCw,
  Users,
  XCircle,
  PieChart,
} from "lucide-react";
import dayjs from "dayjs";
import quarterOfYear from "dayjs/plugin/quarterOfYear";
import isoWeek from "dayjs/plugin/isoWeek";
import { LeaveRequestsChart } from "@/components/leave-requests-chart";
import { ReportSkeleton, SectionCard, StatCard } from "@/components/report-ui";

dayjs.extend(quarterOfYear);
dayjs.extend(isoWeek);

interface LeaveTypeStats {
  type: string;
  count: number;
  hours: number;
  approved: number;
  rejected: number;
  pending: number;
}

interface LeaveTimePeriodStats {
  period: string;
  total: number;
  hours: number;
  approved: number;
  rejected: number;
  pending: number;
  byType: Record<string, { count: number; hours: number }>;
}

interface LeaveSummary {
  total: number;
  totalHours: number;
  approved: number;
  rejected: number;
  pending: number;
  approvalRate: number;
}

interface EmployeeLeave {
  employeeId: number;
  employeeCode: string;
  name: string;
  department: string;
  position?: string;
  leave: {
    total: number;
    hours: number;
    approved: number;
    byType: Record<string, { count: number; hours: number }>;
  };
}

interface LeaveReportData {
  data: LeaveTypeStats[] | LeaveTimePeriodStats[];
  summary: LeaveSummary;
  employeeDetails: EmployeeLeave[];
}

interface RowType {
  id: number;
  employeeCode: string;
  name: string;
  department: string;
  totalRequests: number;
  totalHours: number;
  totalApproved: number;
  popularType: string;
}

const DATE_RANGES = [
  { value: "week", label: "Tuần này" },
  { value: "month", label: "Tháng này" },
  { value: "quarter", label: "Quý này" },
  { value: "year", label: "Năm này" },
];

const DEPARTMENTS = ["KD", "SCC", "ĐS", "HC", "CV", "PT", "KT", "IT", "CS"].map(
  (v) => ({ value: v, label: v }),
);

const LEAVE_TYPE_NAMES: Record<string, string> = {
  PN: "Phép năm",
  NB: "Nghỉ bù",
  PC: "Phép cưới",
  PT: "Phép tang",
  Cgt: "Công tác",
  PB: "Phép bệnh",
};

const typeName = (t: string) => LEAVE_TYPE_NAMES[t] || t;

const pct = (n: number, total: number, digits = 1) =>
  total > 0 ? ((n / total) * 100).toFixed(digits) : "0";

// Dùng dayjs (giờ local) thay cho toISOString() — tránh lệch 1 ngày ở múi giờ UTC+7
function getRange(range: string) {
  const unit = range === "week" ? "isoWeek" : (range as any);
  return {
    startDate: dayjs().startOf(unit).format("YYYY-MM-DD"),
    endDate: dayjs().endOf(unit).format("YYYY-MM-DD"),
  };
}

export default function LeaveReportPage() {
  const [dateRange, setDateRange] = useState("month");
  const [department, setDepartment] = useState<string | undefined>();
  const [reportData, setReportData] = useState<LeaveReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let ignore = false; // bỏ qua kết quả của request cũ khi đổi bộ lọc nhanh

    async function fetchLeaveReport() {
      setLoading(true);
      setError(null);
      try {
        const { startDate, endDate } = getRange(dateRange);
        const params = new URLSearchParams({ startDate, endDate });
        if (department) params.append("department", department);

        const res = await fetch(`/api/report/leave?${params.toString()}`);
        if (!res.ok) throw new Error(`Lỗi khi tải dữ liệu: ${res.status}`);
        const data = await res.json();
        if (!ignore) setReportData(data);
      } catch (err) {
        console.error("Error fetching leave report:", err);
        if (!ignore)
          setError(
            err instanceof Error
              ? err.message
              : "Đã xảy ra lỗi khi tải dữ liệu",
          );
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    fetchLeaveReport();
    return () => {
      ignore = true;
    };
  }, [dateRange, department, reloadKey]);

  const summary = reportData?.summary ?? {
    total: 0,
    totalHours: 0,
    approved: 0,
    rejected: 0,
    pending: 0,
    approvalRate: 0,
  };

  const dataSource: RowType[] = useMemo(
    () =>
      (reportData?.employeeDetails ?? []).map((emp) => {
        let popular = { type: "", count: 0 };
        Object.entries(emp.leave.byType).forEach(([type, d]) => {
          if (d.count > popular.count) popular = { type, count: d.count };
        });
        return {
          id: emp.employeeId,
          employeeCode: emp.employeeCode,
          name: emp.name,
          department: emp.department || "N/A",
          totalRequests: emp.leave.total,
          totalHours: emp.leave.hours,
          totalApproved: emp.leave.approved,
          popularType: popular.type
            ? `${typeName(popular.type)} (${popular.count})`
            : "N/A",
        };
      }),
    [reportData],
  );

  const columns = [
    {
      title: "Mã NV",
      dataIndex: "employeeCode",
      key: "employeeCode",
      width: 90,
    },
    {
      title: "Tên nhân viên",
      dataIndex: "name",
      key: "name",
      width: 180,
      render: (t: string) => (
        <span className="font-semibold text-slate-900">{t}</span>
      ),
    },
    {
      title: "Phòng ban",
      dataIndex: "department",
      key: "department",
      width: 110,
    },
    {
      title: "Tổng đơn",
      dataIndex: "totalRequests",
      key: "totalRequests",
      width: 100,
      align: "center" as const,
      sorter: (a: RowType, b: RowType) => a.totalRequests - b.totalRequests,
    },
    {
      title: "Tổng giờ",
      dataIndex: "totalHours",
      key: "totalHours",
      width: 100,
      align: "center" as const,
      sorter: (a: RowType, b: RowType) => a.totalHours - b.totalHours,
    },
    {
      title: "Chấp thuận",
      key: "approved",
      width: 150,
      align: "center" as const,
      render: (_: unknown, r: RowType) => (
        <Tag color="green" className="!m-0">
          {r.totalApproved}/{r.totalRequests} (
          {pct(r.totalApproved, r.totalRequests, 0)}%)
        </Tag>
      ),
    },
    {
      title: "Loại phép phổ biến",
      dataIndex: "popularType",
      key: "popularType",
      width: 160,
    },
  ];

  return (
    <div className="w-full">
      {/* Tiêu đề + bộ lọc */}
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
        <div>
          <h2 className="m-0 text-xl font-bold text-slate-900 sm:text-2xl">
            Báo cáo nghỉ phép
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Số đơn, số giờ và tình trạng duyệt theo thời gian
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={dateRange}
            onChange={setDateRange}
            options={DATE_RANGES}
            style={{ width: 140 }}
          />
          <Select
            allowClear
            value={department}
            onChange={setDepartment}
            options={DEPARTMENTS}
            placeholder="Bộ phận"
            style={{ width: 110 }}
          />
          <Button
            icon={<RefreshCw size={14} />}
            loading={loading}
            onClick={() => setReloadKey((k) => k + 1)}
          >
            Làm mới
          </Button>
        </div>
      </div>

      {loading && !reportData ? (
        <ReportSkeleton />
      ) : error && !reportData ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-white py-16 text-slate-500">
          <span className="text-sm">{error}</span>
          <Button type="primary" onClick={() => setReloadKey((k) => k + 1)}>
            Thử lại
          </Button>
        </div>
      ) : (
        <div
          className={`space-y-4 transition-opacity sm:space-y-6 ${
            loading ? "opacity-60" : ""
          }`}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Tổng đơn nghỉ phép"
              value={summary.total}
              icon={<FileText size={22} />}
              tone="bg-sky-50 text-sky-600"
              footer={`${summary.totalHours} giờ`}
            />
            <StatCard
              label="Đã duyệt"
              value={summary.approved}
              icon={<CheckCircle2 size={22} />}
              tone="bg-emerald-50 text-emerald-600"
              footer={`${pct(summary.approved, summary.total)}% tổng đơn`}
            />
            <StatCard
              label="Đang chờ duyệt"
              value={summary.pending}
              icon={<Clock size={22} />}
              tone="bg-amber-50 text-amber-600"
              footer={`${pct(summary.pending, summary.total)}% tổng đơn`}
            />
            <StatCard
              label="Từ chối"
              value={summary.rejected}
              icon={<XCircle size={22} />}
              tone="bg-red-50 text-red-600"
              footer={`${pct(summary.rejected, summary.total)}% tổng đơn`}
            />
          </div>

          <SectionCard
            icon={<PieChart size={20} />}
            title="Thống kê nghỉ phép theo loại"
            subtitle="Phân bố đơn theo từng loại phép"
          >
            <LeaveRequestsChart leaveTypeData={reportData?.data ?? []} />
          </SectionCard>

          <SectionCard
            icon={<Users size={20} />}
            title="Chi tiết nghỉ phép theo nhân viên"
            subtitle="Số đơn, số giờ và loại phép dùng nhiều nhất"
          >
            <Table<RowType>
              rowKey="id"
              dataSource={dataSource}
              columns={columns}
              pagination={{ pageSize: 10, hideOnSinglePage: true }}
              locale={{ emptyText: "Không có dữ liệu" }}
              scroll={{ x: 800 }}
              size="middle"
            />
          </SectionCard>
        </div>
      )}
    </div>
  );
}

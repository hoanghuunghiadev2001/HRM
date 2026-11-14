/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useMemo, useState } from "react";
import { Button, Select, Table } from "antd";
import {
  AlarmClock,
  CalendarCheck,
  Clock,
  RefreshCw,
  TrendingUp,
  UserX,
} from "lucide-react";
import dayjs from "dayjs";
import quarterOfYear from "dayjs/plugin/quarterOfYear";
import isoWeek from "dayjs/plugin/isoWeek";
import { AttendanceOverview } from "@/components/attendance-overview";
import { ReportSkeleton, SectionCard, StatCard } from "@/components/report-ui";

dayjs.extend(quarterOfYear);
dayjs.extend(isoWeek);

const DATE_RANGES = [
  { value: "week", label: "Tuần này" },
  { value: "month", label: "Tháng này" },
  { value: "quarter", label: "Quý này" },
  { value: "year", label: "Năm nay" },
];

const GROUP_BY = [
  { value: "day", label: "Theo ngày" },
  { value: "week", label: "Theo tuần" },
  { value: "month", label: "Theo tháng" },
];

// ⚠️ Giá trị này cần khớp với tham số `department` mà /api/report/attendance đang lọc
const DEPARTMENTS = ["KD", "SCC", "ĐS", "HC", "CV", "PT", "KT", "IT", "CS"].map(
  (v) => ({ value: v, label: v }),
);

// Dùng dayjs (giờ local) thay cho toISOString() — tránh lệch 1 ngày ở múi giờ UTC+7
function getRange(range: string) {
  const unit = range === "week" ? "isoWeek" : (range as any);
  return {
    startDate: dayjs().startOf(unit).format("YYYY-MM-DD"),
    endDate: dayjs().format("YYYY-MM-DD"),
  };
}

const num = (v: any) => Number(v) || 0;
const fmt = (v: any) => (v === undefined || v === null ? "-" : v);

export default function AttendanceReportPage() {
  const [dateRange, setDateRange] = useState("month");
  const [department, setDepartment] = useState<string | undefined>();
  const [groupBy, setGroupBy] = useState("day");
  const [reportData, setReportData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let ignore = false; // bỏ qua kết quả của request cũ khi đổi bộ lọc nhanh

    async function fetchAttendanceReport() {
      setLoading(true);
      setError(false);
      try {
        const { startDate, endDate } = getRange(dateRange);
        const params = new URLSearchParams({ startDate, endDate, groupBy });
        if (department) params.append("department", department);

        const res = await fetch(`/api/report/attendance?${params.toString()}`);
        if (!res.ok) throw new Error("Failed");
        const data = await res.json();
        if (!ignore) setReportData(data);
      } catch (err) {
        console.error("Error fetching attendance report:", err);
        if (!ignore) setError(true);
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    fetchAttendanceReport();
    return () => {
      ignore = true;
    };
  }, [dateRange, department, groupBy, reloadKey]);

  const summary = reportData?.summary;

  const dataSource = useMemo(
    () =>
      (reportData?.data ?? []).map((item: any) => {
        const emp = item.employee ?? item;
        const att = emp.attendance ?? item.attendance ?? {};
        return {
          key: emp.employeeId ?? emp.employeeCode,
          employeeCode: emp.employeeCode,
          name: emp.name,
          department: emp.workInfo?.department || "N/A",
          total: att.total,
          present: att.present,
          onTime: att.onTime,
          late: att.late,
          absent: att.absent,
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
    ...(
      [
        ["Tổng ngày", "total"],
        ["Đi làm", "present"],
        ["Đúng giờ", "onTime"],
        ["Đi muộn", "late"],
        ["Vắng mặt", "absent"],
      ] as const
    ).map(([title, key]) => ({
      title,
      dataIndex: key,
      key,
      width: 90,
      align: "center" as const,
      render: (v: any) => <span className="text-slate-700">{fmt(v)}</span>,
    })),
  ];

  return (
    <div className="mx-auto w-full max-w-[1200px]">
      {/* Tiêu đề + bộ lọc */}
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
        <div>
          <h2 className="m-0 text-xl font-bold text-slate-900 sm:text-2xl">
            Báo cáo chấm công
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Tỷ lệ đi làm, đúng giờ và vắng mặt của nhân viên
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
            placeholder="Phòng ban"
            style={{ width: 120 }}
          />
          <Select
            value={groupBy}
            onChange={setGroupBy}
            options={GROUP_BY}
            style={{ width: 130 }}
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
          <span className="text-sm">Không thể tải báo cáo chấm công</span>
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
              label="Tỷ lệ đi làm"
              value={`${num(summary?.attendanceRate).toFixed(1)}%`}
              icon={<TrendingUp size={22} />}
              tone="bg-indigo-50 text-indigo-600"
              footer="Trên tổng số ngày làm việc"
            />
            <StatCard
              label="Đúng giờ"
              value={`${num(summary?.punctualityRate).toFixed(1)}%`}
              icon={<Clock size={22} />}
              tone="bg-emerald-50 text-emerald-600"
              footer="Tỷ lệ đi làm đúng giờ"
            />
            <StatCard
              label="Đi muộn"
              value={`${num(summary?.late).toFixed(1)}%`}
              icon={<AlarmClock size={22} />}
              tone="bg-amber-50 text-amber-600"
              footer="Tỷ lệ đi làm muộn"
            />
            <StatCard
              label="Vắng mặt"
              value={`${num(summary?.absent).toFixed(1)}%`}
              icon={<UserX size={22} />}
              tone="bg-red-50 text-red-600"
              footer="Tỷ lệ vắng mặt"
            />
          </div>

          <SectionCard
            icon={<CalendarCheck size={20} />}
            title="Thống kê chấm công"
            subtitle="Biểu đồ chấm công theo thời gian"
          >
            <AttendanceOverview />
          </SectionCard>

          <SectionCard
            icon={<TrendingUp size={20} />}
            title="Chi tiết chấm công"
            subtitle="Danh sách chi tiết chấm công nhân viên"
          >
            <Table
              columns={columns}
              dataSource={dataSource}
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

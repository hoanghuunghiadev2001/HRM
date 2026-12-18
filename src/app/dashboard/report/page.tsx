"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { App, Button, DatePicker, Dropdown, Input, Segmented, Select, Table, Tag, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import dayjs, { type Dayjs } from "dayjs";
import {
  AlarmClock,
  BarChart3,
  Building2,
  CalendarCheck,
  Download,
  FileSpreadsheet,
  FileText,
  Hourglass,
  Info,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import type { ReportSummary } from "@/lib/report-summary";
import { LEAVE_LABEL } from "@/lib/leave-shared";

// Biểu đồ (recharts) tải lười: khung trang + số liệu hiện ngay, biểu đồ vào sau
const chartLoading = () => <div className="h-[300px] animate-pulse rounded-xl bg-slate-100" />;
const AttendanceTrendChart = dynamic(() => import("./_components/ReportCharts").then((m) => m.AttendanceTrendChart), {
  ssr: false,
  loading: chartLoading,
});
const LeaveTypeChart = dynamic(() => import("./_components/ReportCharts").then((m) => m.LeaveTypeChart), {
  ssr: false,
  loading: chartLoading,
});
const HeadcountChart = dynamic(() => import("./_components/ReportCharts").then((m) => m.HeadcountChart), {
  ssr: false,
  loading: chartLoading,
});

const { RangePicker } = DatePicker;
const nf = new Intl.NumberFormat("vi-VN");
const YMD = "YYYY-MM-DD";

type Brand = "ALL" | "TBD" | "TMP";
type EmpRow = ReportSummary["employees"][number];

const RANGE_PRESETS: { label: string; value: [Dayjs, Dayjs] }[] = [
  { label: "Tháng này", value: [dayjs().startOf("month"), dayjs()] },
  { label: "Tháng trước", value: [dayjs().subtract(1, "month").startOf("month"), dayjs().subtract(1, "month").endOf("month")] },
  {
    label: "Kỳ lương (23 → 22)",
    value: dayjs().date() >= 23
      ? [dayjs().date(23), dayjs().add(1, "month").date(22)]
      : [dayjs().subtract(1, "month").date(23), dayjs().date(22)],
  },
  { label: "Quý này", value: [dayjs().startOf("month").subtract(dayjs().month() % 3, "month"), dayjs()] },
  { label: "Năm nay", value: [dayjs().startOf("year"), dayjs()] },
];

const defaultRange = (): [Dayjs, Dayjs] => [dayjs().startOf("month"), dayjs()];
const fmt = (d: string) => dayjs(d).format("DD/MM/YYYY");
// Đơn chờ duyệt có thể từ năm khác → hiện thêm năm khi khác năm hiện tại
const shortDate = (d: string) => dayjs(d).format(dayjs(d).isSame(dayjs(), "year") ? "DD/MM" : "DD/MM/YY");
const pctText = (v: number | null) => (v === null ? "—" : `${nf.format(v)}%`);

/* ───────── Thành phần giao diện ───────── */

function Kpi({
  icon,
  tone,
  label,
  value,
  hint,
  help,
}: {
  icon: React.ReactNode;
  tone: string;
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  help?: string;
}) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70">
      <div className="flex items-center gap-2">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone}`}>{icon}</span>
        <span className="text-[13px] font-semibold leading-tight text-slate-500">{label}</span>
        {help && (
          <Tooltip title={help}>
            <Info size={13} className="ml-auto shrink-0 cursor-help text-slate-300" />
          </Tooltip>
        )}
      </div>
      <div className="mt-2 text-[26px] font-bold leading-tight tabular-nums text-slate-900">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

function Panel({
  icon,
  title,
  subtitle,
  extra,
  children,
  className = "",
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  extra?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-5 ${className}`}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-[#ff511a]">{icon}</span>
        <div className="min-w-0 flex-1">
          <h3 className="m-0 text-[15px] font-bold text-slate-900">{title}</h3>
          {subtitle && <p className="m-0 text-xs text-slate-500">{subtitle}</p>}
        </div>
        {extra}
      </div>
      {children}
    </section>
  );
}

const Skeleton = () => (
  <div className="animate-pulse space-y-4">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="h-[112px] rounded-2xl bg-slate-100" />
      ))}
    </div>
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <div className="h-[370px] rounded-2xl bg-slate-100 xl:col-span-2" />
      <div className="h-[370px] rounded-2xl bg-slate-100" />
    </div>
    <div className="h-[420px] rounded-2xl bg-slate-100" />
  </div>
);

/* ───────── Trang ───────── */

export default function ReportPage() {
  const { message } = App.useApp();
  const [range, setRange] = useState<[Dayjs, Dayjs]>(defaultRange);
  const [dept, setDept] = useState<number | null>(null);
  const [brand, setBrand] = useState<Brand>("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [restored, setRestored] = useState(false);

  const [data, setData] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<"xlsx" | "pdf" | null>(null);
  const reqId = useRef(0);

  // Khôi phục bộ lọc từ địa chỉ trang (để bấm "Quay lại" không mất bộ lọc)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const from = q.get("from");
    const to = q.get("to");
    if (from && to && dayjs(from, YMD, true).isValid() && dayjs(to, YMD, true).isValid() && from <= to)
      setRange([dayjs(from), dayjs(to)]);
    const d = Number(q.get("dept"));
    if (Number.isInteger(d) && d > 0) setDept(d);
    const b = q.get("brand");
    if (b === "TBD" || b === "TMP") setBrand(b);
    if (q.get("q")) setSearch(q.get("q")!);
    const p = Number(q.get("page"));
    if (p > 1) setPage(p);
    setRestored(true);
  }, []);

  // Ghi bộ lọc hiện tại lên địa chỉ trang (không tạo thêm lịch sử)
  useEffect(() => {
    if (!restored) return;
    const u = new URL(window.location.href);
    const set = (k: string, v?: string | number | null) =>
      v !== undefined && v !== null && v !== "" ? u.searchParams.set(k, String(v)) : u.searchParams.delete(k);
    // Khoảng ngày mặc định (đầu tháng → hôm nay) không ghi lên URL; nhờ vậy lần mở trang
    // đầu không đụng tới history lúc router Next.js đang khởi tạo.
    const [d0, d1] = defaultRange();
    const isDefault = range[0].isSame(d0, "day") && range[1].isSame(d1, "day");
    set("from", isDefault ? null : range[0].format(YMD));
    set("to", isDefault ? null : range[1].format(YMD));
    set("dept", dept);
    set("brand", brand === "ALL" ? null : brand);
    set("q", search.trim() || null);
    set("page", page > 1 ? page : null);
    if (u.href !== window.location.href) window.history.replaceState(window.history.state, "", u);
  }, [restored, range, dept, brand, search, page]);

  const load = useCallback(
    async (refresh = false) => {
      const id = ++reqId.current;
      setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams({ from: range[0].format(YMD), to: range[1].format(YMD) });
        if (dept) qs.set("dept", String(dept));
        if (brand !== "ALL") qs.set("brand", brand);
        if (refresh) qs.set("refresh", "1");
        const res = await fetch(`/api/report/summary?${qs}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || `Lỗi ${res.status}`);
        if (id === reqId.current) setData(json as ReportSummary);
      } catch (e) {
        if (id === reqId.current) setError(e instanceof Error ? e.message : "Không tải được báo cáo");
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    },
    [range, dept, brand],
  );

  useEffect(() => {
    if (restored) load();
  }, [restored, load]);

  const deptOptions = useMemo(
    () => (data?.departments ?? []).map((d) => ({ value: d.id, label: d.name })),
    [data?.departments],
  );
  const deptName = data?.departments.find((d) => d.id === dept)?.name;
  const filterText = [deptName ?? "Tất cả phòng ban", brand === "ALL" ? "TBD + TMP" : brand].join(" · ");

  const rows = useMemo(() => {
    const k = search.trim().toLowerCase();
    const list = data?.employees ?? [];
    if (!k) return list;
    return list.filter(
      (e) => e.name.toLowerCase().includes(k) || e.code.toLowerCase().includes(k) || (e.department ?? "").toLowerCase().includes(k),
    );
  }, [data?.employees, search]);

  const runExport = async (kind: "xlsx" | "pdf") => {
    if (!data) return;
    setExporting(kind);
    try {
      const mod = await import("./_components/export");
      const ctx = {
        data,
        filterText,
        fileBase: `Bao-cao-nhan-su_${data.range.from}_${data.range.to}`,
      };
      if (kind === "xlsx") await mod.exportReportExcel(ctx);
      else await mod.exportReportPdf(ctx);
    } catch (e) {
      console.error(e);
      message.error("Xuất file thất bại");
    } finally {
      setExporting(null);
    }
  };

  const columns: ColumnsType<EmpRow> = [
    { title: "Mã NV", dataIndex: "code", width: 90, fixed: "left", sorter: (a, b) => a.code.localeCompare(b.code, "vi", { numeric: true }) },
    {
      title: "Họ tên",
      dataIndex: "name",
      width: 190,
      fixed: "left",
      sorter: (a, b) => a.name.localeCompare(b.name, "vi"),
      render: (v: string, r) => (
        <div className="min-w-0">
          <div className="truncate font-semibold text-slate-900">{v}</div>
          {!r.isActive && <span className="text-[11px] text-slate-400">Đã nghỉ việc</span>}
        </div>
      ),
    },
    {
      title: "Phòng ban",
      dataIndex: "department",
      width: 180,
      ellipsis: true,
      sorter: (a, b) => (a.department ?? "").localeCompare(b.department ?? "", "vi"),
      render: (v: string | null, r) => (
        <span className="text-slate-600">
          {v ?? "—"}
          {r.brand && <Tag className="!ml-2 !mr-0 !text-[11px]" bordered={false}>{r.brand}</Tag>}
        </span>
      ),
    },
    { title: "Ngày công", dataIndex: "workDays", width: 100, align: "right", sorter: (a, b) => a.workDays - b.workDays },
    {
      title: "Đi muộn",
      dataIndex: "late",
      width: 95,
      align: "right",
      sorter: (a, b) => a.late - b.late,
      render: (v: number) => <span className={v > 0 ? "font-semibold text-orange-600" : "text-slate-400"}>{v}</span>,
    },
    {
      title: "Về sớm",
      dataIndex: "early",
      width: 90,
      align: "right",
      sorter: (a, b) => a.early - b.early,
      render: (v: number) => <span className={v > 0 ? "text-slate-800" : "text-slate-400"}>{v}</span>,
    },
    {
      title: "Thiếu giờ ra",
      dataIndex: "noCheckout",
      width: 110,
      align: "right",
      sorter: (a, b) => a.noCheckout - b.noCheckout,
      render: (v: number) => <span className={v > 0 ? "text-slate-800" : "text-slate-400"}>{v}</span>,
    },
    { title: "Đơn nghỉ", dataIndex: "leaveRequests", width: 95, align: "right", sorter: (a, b) => a.leaveRequests - b.leaveRequests },
    {
      title: "Giờ nghỉ duyệt",
      dataIndex: "leaveApprovedHours",
      width: 125,
      align: "right",
      sorter: (a, b) => a.leaveApprovedHours - b.leaveApprovedHours,
      render: (v: number) => nf.format(v),
    },
    {
      title: "Chờ duyệt",
      dataIndex: "leavePending",
      width: 100,
      align: "right",
      sorter: (a, b) => a.leavePending - b.leavePending,
      render: (v: number) => (v > 0 ? <Tag color="gold" className="!m-0">{v}</Tag> : <span className="text-slate-400">0</span>),
    },
  ];

  const k = data?.kpi;

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-4">
      {/* Tiêu đề + thao tác */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="m-0 text-xl font-bold text-slate-900 sm:text-2xl">Báo cáo nhân sự</h2>
          <p className="mt-1 text-sm text-slate-500">
            Chấm công, nghỉ phép và cơ cấu nhân sự
            {data && ` · ${fmt(data.range.from)} – ${fmt(data.range.to)}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button icon={<RefreshCw size={14} />} loading={loading} onClick={() => load(true)}>
            Làm mới
          </Button>
          <Dropdown
            disabled={!data || !!exporting}
            menu={{
              items: [
                { key: "xlsx", icon: <FileSpreadsheet size={15} />, label: "Excel (.xlsx)" },
                { key: "pdf", icon: <FileText size={15} />, label: "PDF (.pdf)" },
              ],
              onClick: ({ key }) => runExport(key as "xlsx" | "pdf"),
            }}
          >
            <Button type="primary" icon={<Download size={14} />} loading={!!exporting}>
              Xuất báo cáo
            </Button>
          </Dropdown>
        </div>
      </div>

      {/* Bộ lọc */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-200/70">
        <RangePicker
          value={range}
          format="DD/MM/YYYY"
          presets={RANGE_PRESETS}
          allowClear={false}
          onChange={(v) => {
            if (v?.[0] && v?.[1]) {
              setRange([v[0], v[1]]);
              setPage(1);
            }
          }}
          className="w-full sm:w-[260px]"
        />
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          placeholder="Tất cả phòng ban"
          value={dept ?? undefined}
          onChange={(v) => {
            setDept(v ?? null);
            setPage(1);
          }}
          options={deptOptions}
          className="w-full sm:w-[240px]"
        />
        <Segmented<Brand>
          value={brand}
          onChange={(v) => {
            setBrand(v);
            setPage(1);
          }}
          options={[
            { label: "Tất cả", value: "ALL" },
            { label: "TBD", value: "TBD" },
            { label: "TMP", value: "TMP" },
          ]}
        />
        {(dept || brand !== "ALL" || !range[0].isSame(defaultRange()[0], "day") || !range[1].isSame(dayjs(), "day")) && (
          <Button
            type="link"
            onClick={() => {
              setRange(defaultRange());
              setDept(null);
              setBrand("ALL");
              setPage(1);
            }}
          >
            Xoá lọc
          </Button>
        )}
      </div>

      {!data && loading ? (
        <Skeleton />
      ) : !data && error ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-white py-16 text-slate-500">
          <span className="text-sm">{error}</span>
          <Button type="primary" onClick={() => load()}>
            Thử lại
          </Button>
        </div>
      ) : data && k ? (
        <div className={`space-y-4 transition-opacity ${loading ? "pointer-events-none opacity-60" : ""}`}>
          {error && <div className="rounded-xl bg-red-50 px-4 py-2 text-sm text-red-600">{error}</div>}

          {/* KPI */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
            <Kpi
              icon={<Users size={17} />}
              tone="bg-indigo-50 text-indigo-600"
              label="Nhân sự đang làm"
              value={nf.format(k.active)}
              hint={`TBD ${k.activeTBD} · TMP ${k.activeTMP}`}
            />
            <Kpi
              icon={<CalendarCheck size={17} />}
              tone="bg-emerald-50 text-emerald-600"
              label="Tỷ lệ chấm công"
              value={pctText(k.attendanceRate)}
              hint={`${nf.format(k.presentDays)} / ${nf.format(k.expectedDays)} ngày công`}
              help="Số ngày công có chấm công (T2–T7) của nhân sự đang làm ÷ (nhân sự đang làm × số ngày làm việc tính đến hôm nay). Chưa trừ ngày nghỉ phép, nghỉ lễ."
            />
            <Kpi
              icon={<AlarmClock size={17} />}
              tone="bg-orange-50 text-orange-600"
              label="Lượt đi muộn"
              value={nf.format(k.late)}
              hint={`${pctText(k.lateRate)} lượt chấm công`}
              help="Giờ vào sau 08:00 (không tính Chủ nhật)."
            />
            <Kpi
              icon={<Hourglass size={17} />}
              tone="bg-slate-100 text-slate-600"
              label="Về sớm / thiếu giờ ra"
              value={`${nf.format(k.early)} / ${nf.format(k.noCheckout)}`}
              hint="Về trước 17:00 / không có giờ ra"
            />
            <Kpi
              icon={<FileText size={17} />}
              tone="bg-sky-50 text-sky-600"
              label="Đơn nghỉ phép"
              value={nf.format(k.leave.total)}
              hint={
                <span>
                  <b className="text-emerald-600">{k.leave.approved}</b> duyệt · <b className="text-amber-600">{k.leave.pending}</b> chờ ·{" "}
                  <b className="text-red-500">{k.leave.rejected}</b> từ chối
                </span>
              }
              help="Đơn có ngày nghỉ nằm trong kỳ. Không tính đơn đã rút."
            />
            <Kpi
              icon={<BarChart3 size={17} />}
              tone="bg-violet-50 text-violet-600"
              label="Giờ nghỉ đã duyệt"
              value={nf.format(k.leave.approvedHours)}
              hint={`≈ ${nf.format(Math.round(k.leave.approvedHours / 8))} ngày công`}
              help="Chỉ tính phần ngày nghỉ rơi vào kỳ đang xem."
            />
          </div>

          {/* Biểu đồ */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Panel
              className="xl:col-span-2"
              icon={<CalendarCheck size={18} />}
              title={data.trend.granularity === "day" ? "Chấm công theo ngày" : "Chấm công theo tháng"}
              subtitle="Lượt có chấm công, tách đúng giờ / đi muộn"
            >
              <AttendanceTrendChart points={data.trend.points} />
            </Panel>
            <Panel icon={<FileText size={18} />} title="Giờ nghỉ theo loại phép" subtitle="Đã duyệt, trong kỳ">
              <LeaveTypeChart data={data.leaveByType} />
            </Panel>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Panel
              className="xl:col-span-2"
              icon={<Building2 size={18} />}
              title="Nhân sự theo phòng ban"
              subtitle="Nhân viên đang làm, theo thương hiệu"
            >
              <HeadcountChart data={data.headcount} />
            </Panel>
            <Panel
              icon={<Hourglass size={18} />}
              title="Đơn nghỉ đang chờ duyệt"
              subtitle="8 đơn mới nhất (mọi thời điểm)"
            >
              {data.pending.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-400">Không có đơn chờ duyệt</div>
              ) : (
                <ul className="m-0 list-none divide-y divide-slate-100 p-0">
                  {data.pending.map((p) => (
                    <li key={p.id} className="flex items-start justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-900">{p.name}</div>
                        <div className="truncate text-xs text-slate-500">
                          {p.code}
                          {p.department ? ` · ${p.department}` : ""}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <Tag color="gold" className="!m-0">
                          {LEAVE_LABEL[p.leaveType] ?? p.leaveType}
                        </Tag>
                        <div className="mt-1 text-xs tabular-nums text-slate-500">
                          {shortDate(p.startDate)}
                          {dayjs(p.endDate).isSame(dayjs(p.startDate), "day") ? "" : ` – ${shortDate(p.endDate)}`} ·{" "}
                          {p.totalHours}h
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          {/* Bảng chi tiết */}
          <Panel
            icon={<Users size={18} />}
            title="Chi tiết theo nhân viên"
            subtitle={`${nf.format(rows.length)} nhân viên · bấm tiêu đề cột để sắp xếp`}
            extra={
              <Input
                allowClear
                prefix={<Search size={14} className="text-slate-400" />}
                placeholder="Tìm tên, mã NV, phòng ban"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-full sm:w-[260px]"
              />
            }
          >
            <Table<EmpRow>
              rowKey="id"
              size="middle"
              columns={columns}
              dataSource={rows}
              scroll={{ x: 1180 }}
              pagination={{
                current: page,
                pageSize: 20,
                showSizeChanger: false,
                onChange: setPage,
                showTotal: (t, [a, b]) => `${a}–${b} / ${t}`,
              }}
              locale={{ emptyText: "Không có dữ liệu" }}
            />
          </Panel>

          <p className="m-0 text-right text-xs text-slate-400">
            Cập nhật lúc {dayjs(data.generatedAt).format("HH:mm:ss DD/MM/YYYY")} · số liệu được lưu tạm 60 giây
          </p>
        </div>
      ) : null}
    </div>
  );
}

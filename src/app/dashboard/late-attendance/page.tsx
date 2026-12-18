/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { App, Button, DatePicker, Input, Segmented, Select, Spin, Table } from "antd";
import dayjs, { Dayjs } from "dayjs";
import { AlarmClock, Download, Search } from "lucide-react";

interface Row {
  date: string;
  kinds: K[];
  employeeId: number;
  employeeCode: string;
  name: string;
  brand: string | null;
  department: string | null;
  position: string | null;
  checkIn: string | null;
  checkOut: string | null;
  lateMinutes: number;
}

type K = "late" | "missing" | "noIn" | "noOut";
type Kind = "all" | K;

const KIND: Record<K, { label: string; cls: string }> = {
  late: { label: "Đi trễ", cls: "bg-amber-50 text-amber-700" },
  missing: { label: "Không chấm công", cls: "bg-red-50 text-red-600" },
  noIn: { label: "Quên chấm vào", cls: "bg-violet-50 text-violet-700" },
  noOut: { label: "Quên chấm ra", cls: "bg-sky-50 text-sky-700" },
};
const KIND_ORDER: K[] = ["late", "missing", "noIn", "noOut"];
const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const fmtDate = (k: string) => `${WEEKDAYS[dayjs(k).day()]}, ${dayjs(k).format("DD/MM/YYYY")}`;
const fmtLate = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}` : `${m} phút`);

const Tile = ({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) => (
  <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70">
    <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</div>
    <div className="mt-1 text-2xl font-extrabold tabular-nums text-slate-900">{value}</div>
    {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
  </div>
);

export default function LateAttendancePage() {
  const { message } = App.useApp();
  const [scopeBrand, setScopeBrand] = useState<string | null>(null);
  const [denied, setDenied] = useState("");

  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().startOf("day"), dayjs().startOf("day")]);
  const [brand, setBrand] = useState<string | undefined>();
  const [departmentId, setDepartmentId] = useState<number | undefined>();
  const [kind, setKind] = useState<Kind>("all");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [meta, setMeta] = useState({ workDays: 0, employees: 0 });
  const [departments, setDepartments] = useState<{ id: number; name: string }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/departments")
      .then((r) => (r.ok ? r.json() : []))
      .then((j) => setDepartments(Array.isArray(j) ? j : []))
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams({
        from: range[0].format("YYYY-MM-DD"),
        to: range[1].format("YYYY-MM-DD"),
      });
      if (brand) p.set("brand", brand);
      if (departmentId) p.set("departmentId", String(departmentId));
      if (q.trim()) p.set("q", q.trim());
      const r = await fetch(`/api/report/late-attendance?${p}`, { cache: "no-store" });
      const j = await r.json();
      if (r.status === 403) {
        setDenied(j.error || "Bạn chưa được cấp quyền xem danh sách này");
        return;
      }
      if (!r.ok) throw new Error(j.error);
      setRows(j.rows ?? []);
      setMeta({ workDays: j.workDays ?? 0, employees: j.employees ?? 0 });
      setScopeBrand(j.scopeBrand ?? null);
    } catch (e: any) {
      message.error(e.message || "Không tải được danh sách");
    } finally {
      setLoading(false);
    }
  }, [range, brand, departmentId, q, message]);

  useEffect(() => {
    load();
    // ô tìm kiếm: bấm Enter / nút Lọc
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, brand, departmentId]);

  const shown = useMemo(
    () => (kind === "all" ? rows : rows.filter((r) => r.kinds.includes(kind))),
    [rows, kind],
  );
  const stats = useMemo(() => {
    const of = (k: K) => rows.filter((r) => r.kinds.includes(k));
    const count = (k: K) => {
      const list = of(k);
      return { n: list.length, emp: new Set(list.map((r) => r.employeeId)).size };
    };
    const late = of("late");
    return {
      late: count("late"),
      lateAvg: late.length ? Math.round(late.reduce((s, r) => s + r.lateMinutes, 0) / late.length) : 0,
      missing: count("missing"),
      noIn: count("noIn"),
      noOut: count("noOut"),
    };
  }, [rows]);

  const exportExcel = async () => {
    const XLSX = await import("xlsx");
    const data = shown.map((r) => ({
      Ngày: dayjs(r.date).format("DD/MM/YYYY"),
      Thứ: WEEKDAYS[dayjs(r.date).day()],
      MSNV: r.employeeCode,
      "Nhân viên": r.name,
      "Chi nhánh": r.brand ?? "",
      "Bộ phận": r.department ?? "",
      "Chức vụ": r.position ?? "",
      Loại: r.kinds.map((k) => KIND[k].label).join(", "),
      "Giờ vào": r.checkIn ?? "",
      "Giờ ra": r.checkOut ?? "",
      "Số phút trễ": r.kinds.includes("late") ? r.lateMinutes : "",
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), "Trễ - không chấm công");
    XLSX.writeFile(wb, `tre-khong-cham-cong_${range[0].format("YYYYMMDD")}-${range[1].format("YYYYMMDD")}.xlsx`);
  };

  if (denied)
    return (
      <div className="mx-auto mt-10 max-w-md rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200/70">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-orange-50 text-[#ff511a]">
          <AlarmClock size={22} />
        </div>
        <div className="font-bold text-slate-900">Không có quyền xem</div>
        <p className="m-0 mt-1 text-sm text-slate-500">{denied}. Liên hệ Admin để được cấp quyền.</p>
      </div>
    );

  const isToday = range[1].isSame(dayjs(), "day");
  const rangeText = range[0].isSame(range[1], "day")
    ? range[0].format("DD/MM/YYYY")
    : `${range[0].format("DD/MM")} – ${range[1].format("DD/MM/YYYY")}`;

  return (
    <div className="mx-auto w-full max-w-[1200px] p-1 sm:p-2">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-[#ff511a]">
            <AlarmClock size={20} />
          </div>
          <div className="leading-tight">
            <h2 className="m-0 text-xl font-bold text-slate-900">Đi trễ / Không chấm công</h2>
            <p className="m-0 text-xs text-slate-500">
              Đi trễ sau 08:00, không chấm công, quên chấm vào / ra — trừ khi có đơn nghỉ đã duyệt
              {scopeBrand ? ` · chi nhánh ${scopeBrand}` : ""}
            </p>
          </div>
        </div>
        <Button icon={<Download size={15} />} onClick={exportExcel} disabled={!shown.length}>
          Xuất Excel
        </Button>
      </div>

      <div className="mb-4 grid grid-cols-1 gap-2 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-200/70 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1.2fr_1.4fr_auto]">
        <DatePicker.RangePicker
          value={range}
          format="DD/MM/YYYY"
          allowClear={false}
          disabledDate={(d) => d.isAfter(dayjs(), "day")}
          onChange={(v) => v?.[0] && v?.[1] && setRange([v[0], v[1]])}
          presets={[
            { label: "Hôm nay", value: [dayjs().startOf("day"), dayjs().startOf("day")] },
            { label: "Hôm qua", value: [dayjs().subtract(1, "day"), dayjs().subtract(1, "day")] },
            { label: "7 ngày", value: [dayjs().subtract(6, "day"), dayjs()] },
            { label: "Tháng này", value: [dayjs().startOf("month"), dayjs()] },
            {
              label: "Tháng trước",
              value: [dayjs().subtract(1, "month").startOf("month"), dayjs().subtract(1, "month").endOf("month")],
            },
          ]}
        />
        {!scopeBrand ? (
          <Select
            allowClear
            placeholder="Chi nhánh"
            value={brand}
            onChange={setBrand}
            options={[
              { value: "TBD", label: "TBD — Bình Dương" },
              { value: "TMP", label: "TMP — Mỹ Phước" },
            ]}
          />
        ) : (
          <div className="flex items-center rounded-lg bg-slate-50 px-3 text-sm text-slate-500">Chi nhánh {scopeBrand}</div>
        )}
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          placeholder="Phòng ban"
          value={departmentId}
          onChange={setDepartmentId}
          options={departments.map((d) => ({ value: d.id, label: d.name }))}
        />
        <Input
          allowClear
          prefix={<Search size={14} className="text-slate-400" />}
          placeholder="Tên / MSNV nhân viên"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onPressEnter={load}
        />
        <Button type="primary" onClick={load}>
          Lọc
        </Button>
      </div>

      <Spin spinning={loading}>
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Tile label="Đi trễ" value={stats.late.n} sub={`${stats.late.emp} nhân viên`} />
          <Tile label="Trễ trung bình" value={stats.late.n ? fmtLate(stats.lateAvg) : "—"} sub="mỗi lượt" />
          <Tile label="Không chấm công" value={stats.missing.n} sub={`${stats.missing.emp} nhân viên`} />
          <Tile label="Quên chấm vào" value={stats.noIn.n} sub={`${stats.noIn.emp} nhân viên`} />
          <Tile label="Quên chấm ra" value={stats.noOut.n} sub={`${stats.noOut.emp} nhân viên`} />
          <Tile label="Ngày làm việc" value={meta.workDays} sub={`${rangeText} · ${meta.employees} NV`} />
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <Segmented<Kind>
              value={kind}
              onChange={setKind}
              options={[
                { value: "all", label: `Tất cả (${rows.length})` },
                ...KIND_ORDER.map((k) => ({ value: k, label: `${KIND[k].label} (${stats[k].n})` })),
              ]}
            />
            {isToday && dayjs().format("HH:mm") < "17:00" && (
              <span className="text-xs text-slate-500">
                Hôm nay: không chấm công tính sau 08:30, quên chấm ra tính sau 17:00
              </span>
            )}
          </div>
          <Table<Row>
            size="small"
            rowKey={(r) => `${r.date}|${r.employeeId}`}
            dataSource={shown}
            scroll={{ x: 900 }}
            pagination={{ pageSize: 30, showSizeChanger: false }}
            locale={{ emptyText: "Không có ai đi trễ / không chấm công trong khoảng này" }}
            columns={[
              { title: "Ngày", width: 130, render: (_, r) => <span className="font-medium">{fmtDate(r.date)}</span> },
              {
                title: "Nhân viên",
                render: (_, r) => (
                  <div className="leading-tight">
                    <div className="font-medium">{r.name}</div>
                    <div className="text-xs text-slate-400">
                      {r.employeeCode}
                      {r.brand ? ` · ${r.brand}` : ""}
                    </div>
                  </div>
                ),
              },
              {
                title: "Bộ phận",
                render: (_, r) => (
                  <div className="leading-tight">
                    <div>{r.department ?? "—"}</div>
                    {r.position && <div className="text-xs text-slate-400">{r.position}</div>}
                  </div>
                ),
              },
              {
                title: "Loại",
                width: 170,
                render: (_, r) => (
                  <div className="flex flex-wrap gap-1">
                    {r.kinds.map((k) => (
                      <span key={k} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${KIND[k].cls}`}>
                        {KIND[k].label}
                      </span>
                    ))}
                  </div>
                ),
              },
              { title: "Giờ vào", width: 80, align: "center", render: (_, r) => r.checkIn ?? "—" },
              { title: "Giờ ra", width: 80, align: "center", render: (_, r) => r.checkOut ?? "—" },
              {
                title: "Trễ",
                width: 90,
                align: "right",
                sorter: (a, b) => a.lateMinutes - b.lateMinutes,
                render: (_, r) =>
                  r.kinds.includes("late") ? <span className="font-semibold tabular-nums text-amber-700">{fmtLate(r.lateMinutes)}</span> : "",
              },
            ]}
          />
        </div>
      </Spin>
    </div>
  );
}

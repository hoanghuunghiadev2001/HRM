/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { App, Button, DatePicker, Input, Select, Spin, Table, Tooltip } from "antd";
import dayjs, { Dayjs } from "dayjs";
import { CarFront, Download, Search } from "lucide-react";

interface Row {
  bookingId: number;
  proposalId: number;
  title: string;
  status: string;
  startAt: string;
  endAt: string;
  hours: number;
  vehicle: { id: number; name: string; plateNumber: string | null; code: string };
  place: string | null;
  proposer: {
    id: number;
    name: string;
    employeeCode: string;
    brand: string | null;
    department: string | null;
  };
}

const STATUS: Record<string, { label: string; cls: string }> = {
  approved: { label: "Đã duyệt", cls: "bg-green-50 text-green-700" },
  waiting_approval: { label: "Chờ duyệt", cls: "bg-blue-50 text-blue-700" },
  pending_signatures: { label: "Chờ ký", cls: "bg-amber-50 text-amber-700" },
  rejected: { label: "Từ chối", cls: "bg-red-50 text-red-600" },
  cancelled: { label: "Đã rút", cls: "bg-slate-100 text-slate-600" },
};

const fmt = (d: string) => dayjs(d).format("HH:mm DD/MM/YYYY");
const vehicleLabel = (v: Row["vehicle"]) =>
  `${v.name}${v.plateNumber ? ` (${v.plateNumber})` : ""}`;

/** Thanh đo 1 màu (độ lớn), có số bên cạnh — bảng chính là bản xem dạng bảng */
function Bar({ value, max, title }: { value: number; max: number; title: string }) {
  return (
    <Tooltip title={title}>
      <div className="flex items-center gap-2">
        <div className="h-2 flex-1 rounded-full bg-slate-100">
          <div
            className="h-2 rounded-full bg-[#ff511a]"
            style={{ width: `${max ? Math.max(4, (value / max) * 100) : 0}%` }}
          />
        </div>
        <span className="w-8 text-right text-sm font-semibold tabular-nums text-slate-800">
          {value}
        </span>
      </div>
    </Tooltip>
  );
}

const Tile = ({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) => (
  <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70">
    <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</div>
    <div className="mt-1 text-2xl font-extrabold tabular-nums text-slate-900">{value}</div>
    {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
  </div>
);

export default function TestDrivesPage() {
  const { message } = App.useApp();
  // Chi nhánh bị khóa (người chỉ được xem 1 chi nhánh); undefined = chưa biết
  const [scopeBrand, setScopeBrand] = useState<string | null | undefined>();
  const [denied, setDenied] = useState("");

  const [range, setRange] = useState<[Dayjs, Dayjs]>([
    dayjs().startOf("month"),
    dayjs().endOf("day"),
  ]);
  const [brand, setBrand] = useState<string | undefined>();
  const [vehicleId, setVehicleId] = useState<number | undefined>();
  const [status, setStatus] = useState<string | undefined>();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/vehicles")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setVehicles(j?.vehicles ?? []))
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
      if (vehicleId) p.set("vehicleId", String(vehicleId));
      if (status) p.set("status", status);
      if (q.trim()) p.set("q", q.trim());
      const r = await fetch(`/api/report/test-drives?${p}`, { cache: "no-store" });
      const j = await r.json();
      if (r.status === 403) {
        setDenied(j.error || "Bạn chưa được cấp quyền xem thống kê này");
        return;
      }
      if (!r.ok) throw new Error(j.error);
      setRows(j.rows ?? []);
      setScopeBrand(j.scopeBrand ?? null);
    } catch (e: any) {
      message.error(e.message || "Không tải được thống kê");
    } finally {
      setLoading(false);
    }
  }, [range, brand, vehicleId, status, q, message]);

  useEffect(() => {
    load();
    // chỉ tự tải lại khi đổi bộ lọc dạng chọn; ô tìm kiếm bấm Enter / nút Lọc
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, brand, vehicleId, status]);

  const stats = useMemo(() => {
    const vehicleCount = new Set(rows.map((r) => r.vehicle.id)).size;
    const hours = Math.round(rows.reduce((s, r) => s + r.hours, 0) * 10) / 10;
    const approved = rows.filter((r) => r.status === "approved").length;

    const byVehicle = new Map<number, { vehicle: Row["vehicle"]; count: number; hours: number }>();
    const bySales = new Map<number, { p: Row["proposer"]; count: number; hours: number }>();
    for (const r of rows) {
      const v = byVehicle.get(r.vehicle.id) ?? { vehicle: r.vehicle, count: 0, hours: 0 };
      v.count++;
      v.hours = Math.round((v.hours + r.hours) * 10) / 10;
      byVehicle.set(r.vehicle.id, v);
      const s = bySales.get(r.proposer.id) ?? { p: r.proposer, count: 0, hours: 0 };
      s.count++;
      s.hours = Math.round((s.hours + r.hours) * 10) / 10;
      bySales.set(r.proposer.id, s);
    }
    return {
      total: rows.length,
      vehicleCount,
      hours,
      approved,
      byVehicle: [...byVehicle.values()].sort((a, b) => b.count - a.count),
      bySales: [...bySales.values()].sort((a, b) => b.count - a.count),
    };
  }, [rows]);

  const exportExcel = async () => {
    const XLSX = await import("xlsx");
    const data = rows.map((r) => ({
      "Bắt đầu": fmt(r.startAt),
      "Kết thúc": fmt(r.endAt),
      "Số giờ": r.hours,
      Xe: vehicleLabel(r.vehicle),
      "Địa điểm": r.place ?? "",
      "Nhân viên": r.proposer.name,
      MSNV: r.proposer.employeeCode,
      "Bộ phận": r.proposer.department ?? "",
      "Chi nhánh": r.proposer.brand ?? "",
      "Trạng thái": STATUS[r.status]?.label ?? r.status,
      "Mã đề xuất": r.proposalId,
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), "Lái thử");
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        stats.byVehicle.map((v) => ({ Xe: vehicleLabel(v.vehicle), "Lượt": v.count, "Số giờ": v.hours })),
      ),
      "Theo xe",
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        stats.bySales.map((s) => ({
          "Nhân viên": s.p.name,
          MSNV: s.p.employeeCode,
          "Bộ phận": s.p.department ?? "",
          "Lượt": s.count,
          "Số giờ": s.hours,
        })),
      ),
      "Theo nhân viên",
    );
    XLSX.writeFile(
      wb,
      `lai-thu_${range[0].format("YYYYMMDD")}-${range[1].format("YYYYMMDD")}.xlsx`,
    );
  };

  if (denied)
    return (
      <div className="mx-auto mt-10 max-w-md rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200/70">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-orange-50 text-[#ff511a]">
          <CarFront size={22} />
        </div>
        <div className="font-bold text-slate-900">Không có quyền xem</div>
        <p className="m-0 mt-1 text-sm text-slate-500">
          {denied}. Liên hệ Admin để được cấp quyền.
        </p>
      </div>
    );

  const maxV = stats.byVehicle[0]?.count ?? 0;
  const maxS = stats.bySales[0]?.count ?? 0;

  return (
    <div className="mx-auto w-full max-w-[1200px] p-1 sm:p-2">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-[#ff511a]">
            <CarFront size={20} />
          </div>
          <div className="leading-tight">
            <h2 className="m-0 text-xl font-bold text-slate-900">Thống kê xe lái thử</h2>
            <p className="m-0 text-xs text-slate-500">
              Các lượt xe nội bộ dùng cho khách lái thử
              {scopeBrand ? ` · chi nhánh ${scopeBrand}` : ""}
            </p>
          </div>
        </div>
        <Button icon={<Download size={15} />} onClick={exportExcel} disabled={!rows.length}>
          Xuất Excel
        </Button>
      </div>

      {/* Bộ lọc: 1 hàng phía trên */}
      <div className="mb-4 grid grid-cols-1 gap-2 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-200/70 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1.2fr_1fr_1.4fr_auto]">
        <DatePicker.RangePicker
          value={range}
          format="DD/MM/YYYY"
          allowClear={false}
          onChange={(v) => v?.[0] && v?.[1] && setRange([v[0], v[1]])}
          presets={[
            { label: "Tháng này", value: [dayjs().startOf("month"), dayjs().endOf("day")] },
            {
              label: "Tháng trước",
              value: [
                dayjs().subtract(1, "month").startOf("month"),
                dayjs().subtract(1, "month").endOf("month"),
              ],
            },
            { label: "3 tháng", value: [dayjs().subtract(3, "month").startOf("day"), dayjs().endOf("day")] },
            { label: "Năm nay", value: [dayjs().startOf("year"), dayjs().endOf("day")] },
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
          <div className="hidden lg:block" />
        )}
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          placeholder="Xe"
          value={vehicleId}
          onChange={setVehicleId}
          options={vehicles.map((v) => ({
            value: v.id,
            label: `${v.name}${v.plateNumber ? ` (${v.plateNumber})` : ""}`,
          }))}
        />
        <Select
          allowClear
          placeholder="Chờ + đã duyệt"
          value={status}
          onChange={setStatus}
          options={[
            { value: "approved", label: "Đã duyệt" },
            { value: "waiting_approval", label: "Chờ duyệt" },
            { value: "pending_signatures", label: "Chờ ký" },
            { value: "rejected", label: "Từ chối" },
            { value: "cancelled", label: "Đã rút" },
          ]}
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
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile label="Lượt lái thử" value={stats.total} sub={`${range[0].format("DD/MM")} – ${range[1].format("DD/MM/YYYY")}`} />
          <Tile label="Số xe đã dùng" value={stats.vehicleCount} sub="xe khác nhau" />
          <Tile label="Tổng giờ xe" value={stats.hours} sub="giờ đặt xe" />
          <Tile
            label="Đã duyệt"
            value={stats.approved}
            sub={stats.total ? `${Math.round((stats.approved / stats.total) * 100)}% số lượt` : undefined}
          />
        </div>

        <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70">
            <h3 className="m-0 mb-3 text-sm font-bold text-slate-800">Lượt lái thử theo xe</h3>
            <Table
              size="small"
              rowKey={(r) => r.vehicle.id}
              dataSource={stats.byVehicle}
              pagination={false}
              locale={{ emptyText: "Chưa có lượt lái thử" }}
              columns={[
                { title: "Xe", render: (_, r) => <span className="font-medium">{vehicleLabel(r.vehicle)}</span> },
                {
                  title: "Lượt",
                  width: "45%",
                  render: (_, r) => (
                    <Bar value={r.count} max={maxV} title={`${vehicleLabel(r.vehicle)}: ${r.count} lượt · ${r.hours} giờ`} />
                  ),
                },
                { title: "Giờ", width: 60, align: "right", render: (_, r) => <span className="tabular-nums text-slate-600">{r.hours}</span> },
              ]}
            />
          </div>
          <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70">
            <h3 className="m-0 mb-3 text-sm font-bold text-slate-800">Lượt lái thử theo nhân viên</h3>
            <Table
              size="small"
              rowKey={(r) => r.p.id}
              dataSource={stats.bySales}
              pagination={stats.bySales.length > 10 ? { pageSize: 10, size: "small" } : false}
              locale={{ emptyText: "Chưa có lượt lái thử" }}
              columns={[
                {
                  title: "Nhân viên",
                  render: (_, r) => (
                    <div className="leading-tight">
                      <div className="font-medium">{r.p.name}</div>
                      <div className="text-xs text-slate-400">
                        {r.p.employeeCode}
                        {r.p.department ? ` · ${r.p.department}` : ""}
                      </div>
                    </div>
                  ),
                },
                {
                  title: "Lượt",
                  width: "40%",
                  render: (_, r) => (
                    <Bar value={r.count} max={maxS} title={`${r.p.name}: ${r.count} lượt · ${r.hours} giờ`} />
                  ),
                },
                { title: "Giờ", width: 60, align: "right", render: (_, r) => <span className="tabular-nums text-slate-600">{r.hours}</span> },
              ]}
            />
          </div>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70">
          <h3 className="m-0 mb-3 text-sm font-bold text-slate-800">Chi tiết từng lượt ({rows.length})</h3>
          <Table<Row>
            size="small"
            rowKey="bookingId"
            dataSource={rows}
            scroll={{ x: 900 }}
            pagination={{ pageSize: 20, showSizeChanger: false }}
            locale={{ emptyText: "Chưa có lượt lái thử trong khoảng này" }}
            columns={[
              {
                title: "Thời gian",
                width: 170,
                render: (_, r) => (
                  <div className="leading-tight">
                    <div className="font-medium">{fmt(r.startAt)}</div>
                    <div className="text-xs text-slate-400">→ {fmt(r.endAt)} · {r.hours}h</div>
                  </div>
                ),
              },
              { title: "Xe", render: (_, r) => vehicleLabel(r.vehicle) },
              { title: "Địa điểm", render: (_, r) => r.place || "—" },
              {
                title: "Nhân viên",
                render: (_, r) => (
                  <div className="leading-tight">
                    <div>{r.proposer.name}</div>
                    <div className="text-xs text-slate-400">
                      {r.proposer.employeeCode}
                      {r.proposer.brand ? ` · ${r.proposer.brand}` : ""}
                    </div>
                  </div>
                ),
              },
              {
                title: "Trạng thái",
                width: 110,
                render: (_, r) => (
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS[r.status]?.cls ?? ""}`}>
                    {STATUS[r.status]?.label ?? r.status}
                  </span>
                ),
              },
              {
                title: "",
                width: 70,
                render: (_, r) => (
                  <Link href={`/dashboard/proposal/my-proposals/${r.proposalId}`} className="text-xs">
                    Xem
                  </Link>
                ),
              },
            ]}
          />
        </div>
      </Spin>
    </div>
  );
}

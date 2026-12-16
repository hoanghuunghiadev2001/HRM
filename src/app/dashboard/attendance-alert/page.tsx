"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  App,
  Button,
  DatePicker,
  Input,
  Modal,
  Popconfirm,
  Select,
  Spin,
  Switch,
  Table,
  Tabs,
  Tag,
} from "antd";
import dayjs, { Dayjs } from "dayjs";
import {
  BellRing,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  History,
  Plus,
  Save,
  Trash2,
  UserX,
} from "lucide-react";

// ───────────────────────── Kiểu dữ liệu ─────────────────────────

interface Candidate {
  employeeId: number;
  employeeCode: string;
  name: string;
  brand: string | null;
  department: string | null;
  email: string | null;
  manager: { id: number; name: string; email: string | null } | null;
  noCheckIn30d: boolean;
  logStatus: string | null;
}
interface Preview {
  date: string;
  weekday: string;
  skipReason: "sunday" | "holiday" | null;
  holidayName: string | null;
  stats: { active: number; exempt: number; checkedIn: number; onLeave: number; missing: number };
  candidates: Candidate[];
  blocked: string | null;
  missingRatio: number;
  maxMissingRatio: number;
}
interface LastResult {
  date: string;
  at: string;
  blocked: string | null;
  missing: number;
  active: number;
  missingRatio: number;
  sent: number;
  failed: number;
  skipped: number;
}
interface LogRow {
  id: number;
  status: string;
  toEmails: string | null;
  ccEmails: string | null;
  error: string | null;
  updatedAt: string;
  name: string;
  employeeCode: string;
  department: string | null;
}
interface Overview {
  enabled: boolean;
  lastRun: string | null;
  lastResult: LastResult | null;
  checkTime: string;
  shiftStart: string;
  preview: Preview;
  logs: LogRow[];
}
interface Holiday {
  id: number;
  date: string;
  name: string;
}
interface Emp {
  id: number;
  employeeCode: string;
  name: string;
  department: string | null;
}
interface ExemptRow {
  employeeId: number;
  note: string | null;
  name: string;
  employeeCode: string;
  department: string | null;
  grantedBy?: string;
  createdAt?: string;
}

const STATUS: Record<string, { color: string; label: string }> = {
  sent: { color: "green", label: "Đã gửi" },
  sending: { color: "blue", label: "Đang gửi" },
  failed: { color: "red", label: "Lỗi" },
  skipped: { color: "default", label: "Bỏ qua" },
};

const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;

const Card = ({ children }: { children: React.ReactNode }) => (
  <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-5">{children}</div>
);

const who = (r: { name: string; employeeCode: string; department: string | null }) => (
  <div className="leading-tight">
    <div className="font-semibold">{r.name}</div>
    <div className="text-xs text-slate-500">
      {r.employeeCode}
      {r.department ? ` · ${r.department}` : ""}
    </div>
  </div>
);

// ───────────────────────── Tab: Tổng quan ─────────────────────────

function OverviewTab({ onExempt }: { onExempt: (ids: Candidate[]) => void }) {
  const { message } = App.useApp();
  // Mặc định hôm nay; Chủ nhật thì lùi về thứ Bảy (Chủ nhật không xét)
  const [date, setDate] = useState<Dayjs>(() =>
    dayjs().day() === 0 ? dayjs().subtract(1, "day") : dayjs(),
  );
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(false);
  const [denied, setDenied] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`/api/attendance-alert?date=${date.format("YYYY-MM-DD")}`, {
        cache: "no-store",
      });
      if (r.status === 403) return setDenied(true);
      const j = await r.json();
      if (!r.ok) message.error(j.error || "Không tải được dữ liệu");
      else setData(j);
    } finally {
      setLoading(false);
    }
  }, [date, message]);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (enabled: boolean) => {
    setToggling(true);
    try {
      const r = await fetch("/api/attendance-alert", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) message.success(j.message);
      else message.error(j.error || "Lưu thất bại");
      await load();
    } finally {
      setToggling(false);
    }
  };

  if (denied)
    return <div className="p-6 text-center text-slate-500">Chỉ Admin global mới xem được trang này.</div>;

  const p = data?.preview;
  const stat = (label: string, value: number | string, tone = "text-slate-900") => (
    <div className="rounded-xl bg-slate-50 px-3 py-2">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`text-lg font-bold ${tone}`}>{value}</div>
    </div>
  );

  return (
    <Spin spinning={loading}>
      <div className="flex flex-col gap-4">
        <Card>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="leading-snug">
              <div className="font-semibold text-slate-900">Gửi email tự động</div>
              <div className="text-xs text-slate-500">
                {data?.checkTime ?? "08:30"} thứ 2 – thứ 7 (trừ ngày lễ): nhân viên chưa có giờ vào và
                không có đơn nghỉ đã duyệt phủ giờ vào ca ({data?.shiftStart ?? "08:00"}) nhận email, CC
                quản lý trực tiếp. Mỗi người tối đa 1 email / ngày.
                {" "}Nếu số người sẽ nhận email vượt {pct(data?.preview.maxMissingRatio ?? 0.3)} nhân sự đang
                làm thì coi như dữ liệu chấm công lỗi và không gửi mail nào.
              </div>
              {data?.lastResult && (
                <div
                  className={`mt-2 rounded-lg px-3 py-2 text-xs ${
                    data.lastResult.blocked ? "bg-amber-50 text-amber-700" : "bg-green-50 text-green-700"
                  }`}
                >
                  Lần chạy gần nhất {dayjs(data.lastResult.at).format("HH:mm DD/MM/YYYY")} (ngày{" "}
                  {dayjs(data.lastResult.date).format("DD/MM")}):{" "}
                  {data.lastResult.blocked
                    ? `KHÔNG gửi — ${data.lastResult.blocked}`
                    : `đã gửi ${data.lastResult.sent}, lỗi ${data.lastResult.failed}, bỏ qua ${data.lastResult.skipped} (${data.lastResult.missing}/${data.lastResult.active} = ${pct(data.lastResult.missingRatio)})`}
                </div>
              )}
            </div>
            <Popconfirm
              title={data?.enabled ? "Tắt gửi email tự động?" : "Bật gửi email tự động?"}
              description={
                data?.enabled
                  ? undefined
                  : `Từ ${data?.checkTime ?? "08:30"} các ngày làm việc, hệ thống sẽ gửi email thật cho nhân viên và quản lý.`
              }
              onConfirm={() => toggle(!data?.enabled)}
              okText={data?.enabled ? "Tắt" : "Bật"}
              cancelText="Hủy"
            >
              <Switch checked={!!data?.enabled} loading={toggling} checkedChildren="Bật" unCheckedChildren="Tắt" />
            </Popconfirm>
          </div>
        </Card>

        <Card>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-slate-700">Xem trước ngày</span>
            <DatePicker
              value={date}
              onChange={(d) => d && setDate(d)}
              format="DD/MM/YYYY"
              allowClear={false}
              disabledDate={(d) => d.isAfter(dayjs(), "day") || d.day() === 0}
            />
            {p && <span className="text-sm text-slate-500">{p.weekday}</span>}
          </div>

          {p?.skipReason ? (
            <div className="rounded-xl bg-slate-50 p-4 text-center text-slate-600">
              {p.skipReason === "sunday" ? "Chủ nhật — không xét." : `Ngày lễ: ${p.holidayName} — không xét.`}
            </div>
          ) : p ? (
            <>
              <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                {stat("Đang làm", p.stats.active)}
                {stat("Được miễn", p.stats.exempt)}
                {stat("Đã chấm vào", p.stats.checkedIn, "text-green-600")}
                {stat("Nghỉ có phép", p.stats.onLeave)}
                {stat("Sẽ / đã nhận email", p.stats.missing, "text-[#ff511a]")}
              </div>
              <div
                className={`mb-3 rounded-xl px-3 py-2 text-sm ${
                  p.missingRatio > p.maxMissingRatio ? "bg-red-50 text-red-700" : "bg-slate-50 text-slate-600"
                }`}
              >
                Tỷ lệ thiếu chấm công: <b>{p.stats.missing}/{p.stats.active}</b> nhân sự đang làm ={" "}
                <b>{pct(p.missingRatio)}</b> (ngưỡng an toàn {pct(p.maxMissingRatio)}
                {p.missingRatio > p.maxMissingRatio ? " — VƯỢT NGƯỠNG, sẽ không gửi mail nào" : " — trong ngưỡng"})
              </div>
              {p.blocked && (
                <div className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-700">
                  Nếu chạy bây giờ: <b>không gửi</b> — {p.blocked}
                </div>
              )}
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Button
                  icon={<UserX size={15} />}
                  disabled={!selected.length}
                  onClick={() => {
                    onExempt(p.candidates.filter((c) => selected.includes(c.employeeId)));
                    setSelected([]);
                  }}
                >
                  Thêm {selected.length || ""} người đã chọn vào DS miễn
                </Button>
                <Button
                  type="link"
                  onClick={() =>
                    setSelected(p.candidates.filter((c) => c.noCheckIn30d).map((c) => c.employeeId))
                  }
                >
                  Chọn người không chấm công 30 ngày qua
                </Button>
              </div>
              <Table<Candidate>
                rowKey="employeeId"
                size="small"
                dataSource={p.candidates}
                pagination={{ pageSize: 50, hideOnSinglePage: true }}
                scroll={{ x: 760 }}
                rowSelection={{ selectedRowKeys: selected, onChange: (k) => setSelected(k as number[]) }}
                locale={{ emptyText: "Không có ai thiếu chấm công vào" }}
                columns={[
                  {
                    title: "Nhân viên",
                    render: (_, r) => (
                      <div>
                        {who(r)}
                        {r.noCheckIn30d && (
                          <Tag color="orange" className="mt-1">
                            Không chấm công 30 ngày qua
                          </Tag>
                        )}
                      </div>
                    ),
                  },
                  { title: "Chi nhánh", dataIndex: "brand", width: 90 },
                  {
                    title: "Gửi tới",
                    render: (_, r) => (
                      <div className="text-xs leading-relaxed">
                        <div>{r.email || <span className="text-red-500">Không có email</span>}</div>
                        <div className="text-slate-500">
                          CC: {r.manager ? `${r.manager.name}${r.manager.email ? ` <${r.manager.email}>` : " (không có email)"}` : "— không có quản lý —"}
                        </div>
                      </div>
                    ),
                  },
                  {
                    title: "Trạng thái",
                    width: 110,
                    render: (_, r) =>
                      r.logStatus ? (
                        <Tag color={STATUS[r.logStatus]?.color}>{STATUS[r.logStatus]?.label ?? r.logStatus}</Tag>
                      ) : (
                        <Tag>Chưa gửi</Tag>
                      ),
                  },
                ]}
              />
            </>
          ) : null}
        </Card>

        <Card>
          <div className="mb-2 flex items-center gap-2 font-semibold text-slate-900">
            <History size={16} /> Nhật ký gửi ngày {date.format("DD/MM/YYYY")}
          </div>
          <Table<LogRow>
            rowKey="id"
            size="small"
            dataSource={data?.logs ?? []}
            pagination={{ pageSize: 50, hideOnSinglePage: true }}
            scroll={{ x: 760 }}
            locale={{ emptyText: "Chưa gửi email nào" }}
            columns={[
              { title: "Nhân viên", render: (_, r) => who(r) },
              {
                title: "Người nhận",
                render: (_, r) => (
                  <div className="text-xs leading-relaxed">
                    <div>{r.toEmails || "—"}</div>
                    {r.ccEmails && <div className="text-slate-500">CC: {r.ccEmails}</div>}
                    {r.error && <div className="text-red-500">{r.error}</div>}
                  </div>
                ),
              },
              {
                title: "Trạng thái",
                width: 110,
                render: (_, r) => <Tag color={STATUS[r.status]?.color}>{STATUS[r.status]?.label ?? r.status}</Tag>,
              },
              {
                title: "Lúc",
                width: 90,
                render: (_, r) => dayjs(r.updatedAt).format("HH:mm"),
              },
            ]}
          />
        </Card>
      </div>
    </Spin>
  );
}

// ───────────────────────── Tab: Ngày lễ ─────────────────────────

function HolidayTab() {
  const { message } = App.useApp();
  const [month, setMonth] = useState<Dayjs>(dayjs().startOf("month"));
  const [rows, setRows] = useState<Holiday[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  // Ngày đang mở hộp thoại (thêm / xóa ngày lễ)
  const [picked, setPicked] = useState<Dayjs | null>(null);
  const [name, setName] = useState("");
  // Thêm cả khoảng (vd Tết)
  const [range, setRange] = useState<[Dayjs, Dayjs] | null>(null);
  const [rangeName, setRangeName] = useState("");

  const year = month.year();
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`/api/attendance-alert/holidays?year=${year}`, { cache: "no-store" });
      const j = await r.json();
      if (r.ok) setRows(j.holidays ?? []);
      else message.error(j.error || "Không tải được ngày lễ");
    } finally {
      setLoading(false);
    }
  }, [year, message]);

  useEffect(() => {
    load();
  }, [load]);

  const byDate = useMemo(() => new Map(rows.map((h) => [h.date, h])), [rows]);
  const pickedHoliday = picked ? byDate.get(picked.format("YYYY-MM-DD")) : undefined;

  const create = async (from: Dayjs, to: Dayjs, holidayName: string) => {
    if (!holidayName.trim()) {
      message.warning("Nhập tên ngày lễ");
      return false;
    }
    setSaving(true);
    try {
      const r = await fetch("/api/attendance-alert/holidays", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from: from.format("YYYY-MM-DD"),
          to: to.format("YYYY-MM-DD"),
          name: holidayName,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        message.error(j.error || "Thêm thất bại");
        return false;
      }
      message.success(j.message);
      if (from.year() !== year) setMonth(from.startOf("month"));
      else await load();
      return true;
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: number) => {
    setSaving(true);
    try {
      const r = await fetch(`/api/attendance-alert/holidays?id=${id}`, { method: "DELETE" });
      const j = await r.json().catch(() => ({}));
      if (r.ok) message.success(j.message);
      else message.error(j.error || "Xóa thất bại");
      await load();
    } finally {
      setSaving(false);
    }
  };

  const open = (d: Dayjs) => {
    if (d.day() === 0) return; // Chủ nhật vốn đã nghỉ
    setPicked(d);
    setName(byDate.get(d.format("YYYY-MM-DD"))?.name ?? "");
  };

  const monthHolidays = rows.filter((h) => dayjs(h.date).isSame(month, "month"));

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <Button size="small" icon={<ChevronLeft size={15} />} onClick={() => setMonth((m) => m.subtract(1, "month"))} />
            <DatePicker
              picker="month"
              value={month}
              format="[Tháng] MM/YYYY"
              allowClear={false}
              onChange={(v) => v && setMonth(v.startOf("month"))}
              className="w-40"
            />
            <Button size="small" icon={<ChevronRight size={15} />} onClick={() => setMonth((m) => m.add(1, "month"))} />
            <Button size="small" type="link" onClick={() => setMonth(dayjs().startOf("month"))}>
              Tháng này
            </Button>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded bg-[#ff511a]" /> Ngày lễ
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded bg-slate-200" /> Chủ nhật (luôn nghỉ)
            </span>
          </div>
        </div>
        <div className="mb-2 text-xs text-slate-500">Bấm vào một ngày để đánh dấu / bỏ ngày lễ.</div>

        <Spin spinning={loading || saving}>
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-500">
            {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((w) => (
              <div key={w} className="py-1">
                {w}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: (month.day() + 6) % 7 }).map((_, i) => (
              <div key={`e${i}`} />
            ))}
            {Array.from({ length: month.daysInMonth() }).map((_, i) => {
              const d = month.date(i + 1);
              const key = d.format("YYYY-MM-DD");
              const h = byDate.get(key);
              const sunday = d.day() === 0;
              const today = d.isSame(dayjs(), "day");
              return (
                <button
                  key={key}
                  type="button"
                  disabled={sunday}
                  onClick={() => open(d)}
                  title={h?.name ?? (sunday ? "Chủ nhật" : "Bấm để đánh dấu ngày lễ")}
                  className={`flex min-h-[58px] flex-col items-start rounded-lg border p-1.5 text-left transition sm:min-h-[72px] ${
                    h
                      ? "border-[#ff511a] bg-[#ff511a] text-white"
                      : sunday
                        ? "cursor-not-allowed border-transparent bg-slate-100 text-slate-400"
                        : "cursor-pointer border-slate-200 bg-white hover:border-[#ff511a] hover:bg-orange-50"
                  }`}
                >
                  <span className={`text-sm font-semibold ${today && !h ? "text-[#ff511a]" : ""}`}>{i + 1}</span>
                  {h && <span className="mt-0.5 line-clamp-2 text-[11px] leading-tight">{h.name}</span>}
                </button>
              );
            })}
          </div>
        </Spin>

        {monthHolidays.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {monthHolidays.map((h) => (
              <Tag key={h.id} color="orange" closable onClose={(e) => { e.preventDefault(); remove(h.id); }}>
                {dayjs(h.date).format("DD/MM")} · {h.name}
              </Tag>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <div className="mb-1 text-sm font-medium text-slate-700">Thêm nhanh cả khoảng ngày (vd nghỉ Tết)</div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <DatePicker.RangePicker
            value={range}
            onChange={(v) => setRange(v && v[0] && v[1] ? [v[0], v[1]] : null)}
            format="DD/MM/YYYY"
            className="sm:w-72"
          />
          <Input
            placeholder="Tên (vd Tết Nguyên đán)"
            value={rangeName}
            maxLength={200}
            onChange={(e) => setRangeName(e.target.value)}
          />
          <Button
            type="primary"
            icon={<Plus size={16} />}
            loading={saving}
            disabled={!range}
            onClick={async () => {
              if (range && (await create(range[0], range[1], rangeName))) {
                setMonth(range[0].startOf("month"));
                setRange(null);
                setRangeName("");
              }
            }}
          >
            Thêm
          </Button>
        </div>
      </Card>

      <Modal
        open={!!picked}
        title={
          picked
            ? `${["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"][picked.day()]}, ${picked.format("DD/MM/YYYY")}`
            : ""
        }
        onCancel={() => setPicked(null)}
        footer={null}
        destroyOnHidden
      >
        {pickedHoliday ? (
          <div className="flex flex-col gap-3">
            <div>
              Đang là ngày lễ: <b>{pickedHoliday.name}</b>
            </div>
            <Button
              danger
              icon={<Trash2 size={15} />}
              loading={saving}
              onClick={async () => {
                await remove(pickedHoliday.id);
                setPicked(null);
              }}
            >
              Bỏ ngày lễ này
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="text-sm text-slate-600">Đánh dấu là ngày nghỉ lễ — ngày này không gửi cảnh báo chấm công.</div>
            <Input
              autoFocus
              placeholder="Tên ngày lễ (vd Giỗ Tổ Hùng Vương)"
              value={name}
              maxLength={200}
              onChange={(e) => setName(e.target.value)}
              onPressEnter={async () => picked && (await create(picked, picked, name)) && setPicked(null)}
            />
            <Button
              type="primary"
              icon={<Plus size={16} />}
              loading={saving}
              onClick={async () => picked && (await create(picked, picked, name)) && setPicked(null)}
            >
              Đánh dấu ngày lễ
            </Button>
          </div>
        )}
      </Modal>
    </div>
  );
}

// ───────────────────────── Tab: Miễn cảnh báo ─────────────────────────

function ExemptTab({ pending, onConsumed }: { pending: Candidate[]; onConsumed: () => void }) {
  const { message } = App.useApp();
  const [saved, setSaved] = useState<ExemptRow[]>([]);
  const [rows, setRows] = useState<ExemptRow[]>([]);
  const [employees, setEmployees] = useState<Emp[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [aRes, eRes] = await Promise.all([
        fetch("/api/attendance-alert/exempt", { cache: "no-store" }),
        fetch("/api/employees/allStaff"),
      ]);
      if (aRes.ok) {
        const list: ExemptRow[] = (await aRes.json()).exempts ?? [];
        setSaved(list);
        setRows(list);
      } else message.error("Không tải được danh sách miễn");
      if (eRes.ok) setEmployees((await eRes.json()).data ?? []);
    } finally {
      setLoading(false);
    }
  }, [message]);

  useEffect(() => {
    load();
  }, [load]);

  // Người được chọn từ tab Tổng quan
  useEffect(() => {
    if (!pending.length || loading) return;
    setRows((prev) => {
      const have = new Set(prev.map((r) => r.employeeId));
      return [
        ...prev,
        ...pending
          .filter((c) => !have.has(c.employeeId))
          .map((c) => ({
            employeeId: c.employeeId,
            note: c.noCheckIn30d ? "Không chấm công 30 ngày qua" : null,
            name: c.name,
            employeeCode: c.employeeCode,
            department: c.department,
          })),
      ];
    });
    onConsumed();
  }, [pending, loading, onConsumed]);

  const options = useMemo(() => {
    const taken = new Set(rows.map((r) => r.employeeId));
    return employees
      .filter((e) => !taken.has(e.id))
      .map((e) => ({
        value: e.id,
        label: `${e.name} (${e.employeeCode})${e.department ? ` · ${e.department}` : ""}`,
      }));
  }, [employees, rows]);

  const add = (id: number) => {
    const e = employees.find((x) => x.id === id);
    if (e)
      setRows((prev) => [
        ...prev,
        { employeeId: e.id, note: null, name: e.name, employeeCode: e.employeeCode, department: e.department },
      ]);
  };

  const save = async () => {
    setSaving(true);
    try {
      const r = await fetch("/api/attendance-alert/exempt", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ exempts: rows.map((r) => ({ employeeId: r.employeeId, note: r.note })) }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) message.success(j.message);
      else message.error(j.error || "Lưu thất bại");
      await load();
    } finally {
      setSaving(false);
    }
  };

  const dirty =
    JSON.stringify(rows.map((r) => [r.employeeId, r.note ?? ""])) !==
    JSON.stringify(saved.map((r) => [r.employeeId, r.note ?? ""]));

  return (
    <Card>
      <div className="mb-1 text-sm font-medium text-slate-700">
        Người trong danh sách này không nhận email cảnh báo (lãnh đạo, người không chấm công bằng máy...)
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Select
          showSearch
          className="w-full"
          placeholder="Tìm tên hoặc MSNV để thêm"
          value={null}
          onChange={(v) => v && add(v)}
          optionFilterProp="label"
          options={options}
        />
        <Button type="primary" icon={<Save size={16} />} loading={saving} disabled={!dirty} onClick={save}>
          Lưu{dirty ? " thay đổi" : ""}
        </Button>
      </div>
      <Spin spinning={loading}>
        <Table<ExemptRow>
          className="mt-4"
          rowKey="employeeId"
          size="small"
          dataSource={rows}
          pagination={{ pageSize: 50, hideOnSinglePage: true }}
          scroll={{ x: 620 }}
          locale={{ emptyText: "Chưa có ai được miễn" }}
          columns={[
            { title: "Nhân viên", render: (_, r) => who(r) },
            {
              title: "Ghi chú",
              width: 240,
              render: (_, r) => (
                <Input
                  size="small"
                  value={r.note ?? ""}
                  maxLength={255}
                  placeholder="Lý do (không bắt buộc)"
                  onChange={(e) =>
                    setRows((prev) =>
                      prev.map((x) => (x.employeeId === r.employeeId ? { ...x, note: e.target.value } : x)),
                    )
                  }
                />
              ),
            },
            {
              title: "Người thêm",
              width: 120,
              render: (_, r) =>
                r.grantedBy ? (
                  <div className="text-xs text-slate-500">
                    {r.grantedBy}
                    <br />
                    {r.createdAt && new Date(r.createdAt).toLocaleDateString("vi-VN")}
                  </div>
                ) : (
                  <span className="text-xs text-orange-500">Chưa lưu</span>
                ),
            },
            {
              width: 56,
              render: (_, r) => (
                <Button
                  type="text"
                  danger
                  icon={<Trash2 size={15} />}
                  onClick={() => setRows((prev) => prev.filter((x) => x.employeeId !== r.employeeId))}
                />
              ),
            },
          ]}
        />
      </Spin>
    </Card>
  );
}

// ───────────────────────── Trang ─────────────────────────

export default function AttendanceAlertPage() {
  const [tab, setTab] = useState("overview");
  const [pendingExempt, setPendingExempt] = useState<Candidate[]>([]);
  const consumed = useCallback(() => setPendingExempt([]), []);

  return (
    <div className="mx-auto max-w-5xl p-3 sm:p-6">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-[#ff511a]">
          <BellRing size={20} />
        </div>
        <div className="leading-tight">
          <h2 className="m-0 text-xl font-bold text-slate-900">Cảnh báo không chấm công vào</h2>
          <p className="m-0 text-xs text-slate-500">
            Tự động email cho nhân viên chưa có giờ vào (CC quản lý trực tiếp) mỗi ngày làm việc
          </p>
        </div>
      </div>
      <Tabs
        activeKey={tab}
        onChange={setTab}
        items={[
          {
            key: "overview",
            label: "Tổng quan & xem trước",
            children: (
              <OverviewTab
                onExempt={(list) => {
                  setPendingExempt(list);
                  setTab("exempt");
                }}
              />
            ),
          },
          {
            key: "holidays",
            label: (
              <span className="inline-flex items-center gap-1">
                <CalendarOff size={14} /> Ngày lễ
              </span>
            ),
            children: <HolidayTab />,
          },
          {
            key: "exempt",
            label: (
              <span className="inline-flex items-center gap-1">
                <UserX size={14} /> Miễn cảnh báo
              </span>
            ),
            children: <ExemptTab pending={pendingExempt} onConsumed={consumed} />,
          },
        ]}
      />
    </div>
  );
}

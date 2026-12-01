/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useMemo, useState } from "react";
import {
  App,
  Button,
  DatePicker,
  Input,
  Modal,
  Segmented,
  Select,
  TimePicker,
} from "antd";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import { AlertCircle, Plus, Trash2 } from "lucide-react";
import {
  LEAVE_LABEL,
  LEAVE_OPTIONS,
  SESSION_TIME,
  dayTimes,
  expandPeriod,
  hoursToDays,
  roundDays,
  toMinutes,
  workHoursBetween,
} from "@/lib/leave-shared";

dayjs.extend(utc);
dayjs.extend(timezone);

const TZ = "Asia/Ho_Chi_Minh";
const KEY = "YYYY-MM-DD";

interface DayRow {
  id: number;
  date: string; // YYYY-MM-DD
  startTime: string;
  endTime: string;
  leaveType: string;
}

let seq = 1;

/** Đơn → danh sách từng ngày để sửa (đơn cũ không có ngày thì tách từ bắt đầu / kết thúc) */
function initialRows(leave: any): DayRow[] {
  if (leave?.days?.length) {
    return leave.days.map((d: any) => {
      const t = dayTimes(d);
      return {
        id: seq++,
        date: dayjs.utc(d.date).format(KEY),
        startTime: t.start,
        endTime: t.end,
        leaveType: d.leaveType,
      };
    });
  }
  if (!leave?.startDate || !leave?.endDate) return [];
  const s = dayjs.utc(leave.startDate).tz(TZ);
  const e = dayjs.utc(leave.endDate).tz(TZ);
  const clamp = (v: string, lo: string, hi: string) =>
    toMinutes(v) < toMinutes(lo) ? lo : toMinutes(v) > toMinutes(hi) ? hi : v;
  return expandPeriod({
    from: s.format(KEY),
    to: e.format(KEY),
    startTime: clamp(s.format("HH:mm"), "08:00", "17:00"),
    endTime: clamp(e.format("HH:mm"), "08:00", "17:00"),
    leaveType: leave.leaveType || "PN",
  }).map((d) => ({ id: seq++, ...d }));
}

const sessionOf = (r: DayRow) =>
  (Object.entries(SESSION_TIME).find(
    ([, t]) => t.start === r.startTime && t.end === r.endTime,
  )?.[0] ?? "CUSTOM") as "FULL" | "AM" | "PM" | "CUSTOM";

export default function LeaveEditModal({
  open,
  leave,
  onClose,
  onSaved,
}: {
  open: boolean;
  leave: any;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { message } = App.useApp();
  const [rows, setRows] = useState<DayRow[]>([]);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setRows(initialRows(leave));
      setNote("");
    }
  }, [open, leave]);

  const update = (id: number, patch: Partial<DayRow>) =>
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const addRow = () =>
    setRows((prev) => {
      const last = prev[prev.length - 1];
      let next = last ? dayjs(last.date).add(1, "day") : dayjs();
      // ngày kế tiếp sau dòng cuối (bỏ Chủ nhật; cần Chủ nhật thì chọn lại ngày)
      if (next.day() === 0) next = next.add(1, "day");
      return [
        ...prev,
        {
          id: seq++,
          date: next.format(KEY),
          startTime: "08:00",
          endTime: "17:00",
          leaveType: last?.leaveType || "PN",
        },
      ];
    });

  const sorted = useMemo(
    () =>
      [...rows].sort((a, b) =>
        a.date === b.date
          ? a.startTime.localeCompare(b.startTime)
          : a.date.localeCompare(b.date),
      ),
    [rows],
  );

  const hoursOf = (r: DayRow) =>
    toMinutes(r.startTime) < toMinutes(r.endTime)
      ? workHoursBetween(r.startTime, r.endTime)
      : 0;

  const totalHours = roundDays(sorted.reduce((s, r) => s + hoursOf(r), 0));

  const problems = useMemo(() => {
    const out: string[] = [];
    if (!sorted.length) out.push("Phải còn ít nhất 1 ngày nghỉ.");
    sorted.forEach((r) => {
      const d = dayjs(r.date).format("DD/MM");
      if (toMinutes(r.startTime) >= toMinutes(r.endTime))
        out.push(`Ngày ${d}: giờ kết thúc phải sau giờ bắt đầu.`);
      else if (hoursOf(r) <= 0) out.push(`Ngày ${d}: giờ nằm ngoài giờ làm việc.`);
    });
    for (let i = 1; i < sorted.length; i++) {
      const a = sorted[i - 1];
      const b = sorted[i];
      if (a.date === b.date && toMinutes(b.startTime) < toMinutes(a.endTime)) {
        out.push(`Ngày ${dayjs(b.date).format("DD/MM")} có các khoảng giờ chồng nhau.`);
        break;
      }
    }
    return out;
  }, [sorted]);

  const save = async () => {
    if (problems.length) return message.error(problems[0]);
    if (!note.trim()) return message.error("Vui lòng nhập lý do cập nhật");
    setSaving(true);
    try {
      const r = await fetch("/api/leave/edit", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: leave.id,
          note: note.trim(),
          days: sorted.map(({ date, startTime, endTime, leaveType }) => ({
            date,
            startTime,
            endTime,
            leaveType,
          })),
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return message.error(j.error || "Cập nhật thất bại");
      message.success(j.message || "Đã cập nhật");
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  const oldHours = leave?.totalHours ?? 0;

  return (
    <Modal
      open={open}
      onCancel={onClose}
      centered
      width={720}
      style={{ maxWidth: "calc(100vw - 16px)" }}
      styles={{ body: { maxHeight: "70vh", overflowY: "auto" } }}
      title={
        <div className="pr-6">
          <p className="m-0 text-lg font-bold text-slate-900">Cập nhật đơn nghỉ phép</p>
          <p className="m-0 mt-0.5 text-xs font-normal text-slate-500">
            {leave?.employee?.name} ({leave?.employee?.employeeCode}) · mỗi dòng là 1
            ngày, sửa giờ / loại phép hoặc xóa ngày không nghỉ
          </p>
        </div>
      }
      footer={
        <div className="flex gap-2 sm:justify-end">
          <Button size="large" className="flex-1 sm:flex-none" onClick={onClose}>
            Hủy
          </Button>
          <Button
            size="large"
            type="primary"
            className="flex-1 sm:flex-none"
            loading={saving}
            onClick={save}
          >
            Lưu cập nhật
          </Button>
        </div>
      }
    >
      <div className="space-y-2.5">
        {sorted.map((r) => {
          const ses = sessionOf(r);
          return (
            <div
              key={r.id}
              className="rounded-xl bg-white p-3 ring-1 ring-slate-200"
            >
              <div className="flex flex-wrap items-center gap-2">
                <DatePicker
                  value={dayjs(r.date)}
                  format="ddd DD/MM/YYYY"
                  allowClear={false}
                  inputReadOnly
                  onChange={(v) => v && update(r.id, { date: v.format(KEY) })}
                  style={{ width: 160 }}
                />
                <Segmented
                  value={ses}
                  onChange={(v) =>
                    v !== "CUSTOM" &&
                    update(r.id, {
                      startTime: SESSION_TIME[v as "FULL"].start,
                      endTime: SESSION_TIME[v as "FULL"].end,
                    })
                  }
                  options={[
                    { value: "FULL", label: "Cả ngày" },
                    { value: "AM", label: "Sáng" },
                    { value: "PM", label: "Chiều" },
                    ...(ses === "CUSTOM" ? [{ value: "CUSTOM", label: "Theo giờ" }] : []),
                  ]}
                />
                <div className="ml-auto flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-slate-600">
                    {hoursOf(r)}h
                  </span>
                  <Button
                    type="text"
                    danger
                    size="small"
                    icon={<Trash2 size={14} />}
                    onClick={() => setRows((prev) => prev.filter((x) => x.id !== r.id))}
                  />
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <TimePicker
                  value={dayjs(r.startTime, "HH:mm")}
                  format="HH:mm"
                  minuteStep={15}
                  allowClear={false}
                  needConfirm={false}
                  inputReadOnly
                  onChange={(v) => v && update(r.id, { startTime: v.format("HH:mm") })}
                  style={{ width: 90 }}
                />
                <span className="text-slate-400">→</span>
                <TimePicker
                  value={dayjs(r.endTime, "HH:mm")}
                  format="HH:mm"
                  minuteStep={15}
                  allowClear={false}
                  needConfirm={false}
                  inputReadOnly
                  onChange={(v) => v && update(r.id, { endTime: v.format("HH:mm") })}
                  style={{ width: 90 }}
                />
                <Select
                  value={r.leaveType}
                  options={LEAVE_OPTIONS}
                  onChange={(v) => update(r.id, { leaveType: v })}
                  className="min-w-[180px] flex-1"
                />
              </div>
            </div>
          );
        })}

        <Button block type="dashed" icon={<Plus size={15} />} onClick={addRow}>
          Thêm ngày
        </Button>

        <div className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700 ring-1 ring-slate-100">
          Tổng sau khi sửa: <b>{hoursToDays(totalHours)} ngày</b> ({totalHours} giờ)
          <span className="text-slate-400">
            {" "}
            · trước: {hoursToDays(oldHours)} ngày ({oldHours} giờ)
          </span>
          {Object.entries(
            sorted.reduce<Record<string, number>>((m, r) => {
              m[r.leaveType] = (m[r.leaveType] ?? 0) + hoursOf(r);
              return m;
            }, {}),
          ).length > 1 && (
            <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
              {Object.entries(
                sorted.reduce<Record<string, number>>((m, r) => {
                  m[r.leaveType] = (m[r.leaveType] ?? 0) + hoursOf(r);
                  return m;
                }, {}),
              ).map(([t, h]) => (
                <span key={t} className="rounded bg-white px-1.5 py-0.5 ring-1 ring-slate-200">
                  <b className="text-[#ff511a]">{t}</b> {LEAVE_LABEL[t]}: {hoursToDays(h)} ngày
                </span>
              ))}
            </div>
          )}
        </div>

        {problems.length > 0 && (
          <div className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600 ring-1 ring-red-100">
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            <span>{problems.join(" ")}</span>
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-[13px] font-semibold text-slate-700">
            Lý do cập nhật <span className="text-red-500">*</span>
          </label>
          <Input.TextArea
            rows={2}
            maxLength={500}
            showCount
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="VD: Thực tế chỉ nghỉ buổi sáng 02/12, chiều đi làm lại"
          />
          <p className="mt-1 text-xs text-slate-400">
            Người xin phép và người duyệt sẽ nhận thông báo kèm nội dung trước / sau.
          </p>
        </div>
      </div>
    </Modal>
  );
}

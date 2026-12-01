"use client";

import {
  LEAVE_LABEL,
  LeaveDayRecord,
  formatPeriod,
  groupLeavePeriods,
  hoursToDays,
  isSunday,
} from "@/lib/leave-shared";

/** Các khoảng nghỉ của 1 đơn (gộp các ngày liên tiếp) + tổng theo loại phép */
export default function LeaveDaysTable({ days }: { days?: LeaveDayRecord[] }) {
  if (!days || days.length === 0) return null;

  const periods = groupLeavePeriods(days);
  const byType: Record<string, number> = {};
  days.forEach(
    (d) => (byType[d.leaveType] = (byType[d.leaveType] ?? 0) + d.hours),
  );

  return (
    <div className="mt-3 overflow-hidden rounded-xl ring-1 ring-slate-200">
      <div className="bg-slate-50 px-3.5 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
        Khoảng nghỉ ({periods.length}) ·{" "}
        {days.some((d) => isSunday(d.date.slice(0, 10)))
          ? "có tính Chủ nhật"
          : "không tính Chủ nhật"}
      </div>
      <div className="divide-y divide-slate-100">
        {periods.map((p, i) => (
          <div
            key={i}
            className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3.5 py-2.5 text-sm"
          >
            <span className="font-semibold text-slate-800">
              {formatPeriod(p)}
            </span>
            <span className="flex items-center gap-2">
              <span className="text-xs text-slate-500">
                {hoursToDays(p.hours)} ngày ({p.hours}h)
              </span>
              <span
                className="rounded-md bg-orange-50 px-2 py-0.5 text-xs font-bold text-[#ff511a]"
                title={LEAVE_LABEL[p.leaveType]}
              >
                {p.leaveType}
              </span>
            </span>
          </div>
        ))}
      </div>
      {Object.keys(byType).length > 1 && (
        <div className="flex flex-wrap gap-1.5 border-t border-slate-100 bg-slate-50/60 px-3.5 py-2">
          {Object.entries(byType).map(([t, h]) => (
            <span
              key={t}
              className="rounded-md bg-white px-2 py-0.5 text-xs text-slate-600 ring-1 ring-slate-200"
            >
              <b className="text-[#ff511a]">{t}</b> {LEAVE_LABEL[t]}:{" "}
              {hoursToDays(h)} ngày
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

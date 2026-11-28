"use client";

import { useEffect, useState } from "react";
import { Select, Spin } from "antd";
import dayjs from "dayjs";
import { CalendarCheck, PieChart } from "lucide-react";
import {
  ANNUAL_LEAVE_TYPE,
  LEAVE_LABEL,
  LEAVE_TYPES,
  LeaveSummary,
} from "@/lib/leave-shared";

interface Props {
  /** đổi giá trị để tải lại (vd sau khi tạo / rút đơn) */
  refreshKey?: number;
}

/** Số phép năm còn lại + thống kê số ngày nghỉ theo từng loại phép */
export default function LeaveStatsPanel({ refreshKey }: Props) {
  const [year, setYear] = useState<number>(dayjs().year());
  const [data, setData] = useState<LeaveSummary | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/leave/balance?year=${year}`);
        const json = await res.json();
        if (!cancelled && res.ok) setData(json);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [year, refreshKey]);

  const thisYear = dayjs().year();
  const yearOptions = [thisYear + 1, thisYear, thisYear - 1, thisYear - 2].map(
    (y) => ({ value: y, label: `Năm ${y}` }),
  );

  const pct =
    data && data.annualDays
      ? Math.min(
          100,
          Math.round(
            ((data.usedAnnual + data.pendingAnnual) / data.annualDays) * 100,
          ),
        )
      : 0;
  const usedPct =
    data && data.annualDays
      ? Math.min(100, Math.round((data.usedAnnual / data.annualDays) * 100))
      : 0;

  const typesWithData = LEAVE_TYPES.filter(
    (t) =>
      t !== ANNUAL_LEAVE_TYPE &&
      ((data?.byType[t]?.approved ?? 0) > 0 ||
        (data?.byType[t]?.pending ?? 0) > 0),
  );

  return (
    <div className="mb-4 grid grid-cols-1 gap-3 sm:mb-6 lg:grid-cols-5">
      {/* Phép năm */}
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 lg:col-span-2">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
            <CalendarCheck size={17} className="text-[#ff511a]" />
            Phép năm còn lại
          </div>
          <Select
            size="small"
            value={year}
            onChange={setYear}
            options={yearOptions}
            style={{ width: 110 }}
          />
        </div>

        {loading && !data ? (
          <Spin />
        ) : !data || data.annualDays === null ? (
          <div className="rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-700">
            Chưa được HR cấp số phép năm {year}.
            {data && (data.usedAnnual > 0 || data.pendingAnnual > 0) && (
              <span className="block text-xs text-red-500">
                Đã dùng {data.usedAnnual} ngày, chờ duyệt {data.pendingAnnual}{" "}
                ngày.
              </span>
            )}
          </div>
        ) : (
          <>
            <div className="flex items-end gap-1.5">
              <span
                className={`text-3xl font-bold ${(data.remaining ?? 0) < 0 ? "text-red-600" : "text-slate-900"}`}
              >
                {data.remaining}
              </span>
              <span className="pb-1 text-sm text-slate-500">
                / {data.annualDays} ngày
              </span>
            </div>
            <div className="relative mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className="absolute inset-y-0 left-0 bg-orange-200"
                style={{ width: `${pct}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 bg-[#ff511a]"
                style={{ width: `${usedPct}%` }}
              />
            </div>
            <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <i className="h-2 w-2 rounded-full bg-[#ff511a]" />
                Đã duyệt {data.usedAnnual}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i className="h-2 w-2 rounded-full bg-orange-200" />
                Chờ duyệt {data.pendingAnnual}
              </span>
              <span className="font-semibold text-slate-800">
                Còn lại sau chờ duyệt {data.available}
              </span>
            </div>
          </>
        )}
      </div>

      {/* Thống kê theo loại */}
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 lg:col-span-3">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700">
          <PieChart size={17} className="text-[#0f2342]" />
          Số ngày nghỉ theo loại phép · {year}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {LEAVE_TYPES.map((t) => {
            const s = data?.byType[t];
            const has = (s?.approved ?? 0) > 0 || (s?.pending ?? 0) > 0;
            return (
              <div
                key={t}
                className={`rounded-xl px-3 py-2 ring-1 ${
                  has ? "bg-slate-50 ring-slate-200" : "ring-slate-100"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#ff511a]">{t}</span>
                  <span
                    className={`text-base font-bold ${has ? "text-slate-900" : "text-slate-300"}`}
                  >
                    {s?.approved ?? 0}
                  </span>
                </div>
                <div className="truncate text-[11px] text-slate-500">
                  {LEAVE_LABEL[t]}
                </div>
                {(s?.pending ?? 0) > 0 && (
                  <div className="text-[11px] text-orange-600">
                    +{s!.pending} chờ duyệt
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {typesWithData.length === 0 && data && data.usedAnnual === 0 && (
          <p className="m-0 mt-2 text-xs text-slate-400">
            Chưa có ngày nghỉ nào trong năm {year}.
          </p>
        )}
      </div>
    </div>
  );
}

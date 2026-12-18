"use client";
// Biểu đồ của trang Báo cáo — tách riêng để tải lười (next/dynamic), không chặn
// lần hiển thị đầu tiên của trang.
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ReportSummary } from "@/lib/report-summary";
import { LEAVE_LABEL } from "@/lib/leave-shared";

// Bảng màu phân loại đã kiểm định (slot 1 xanh, slot 2 cam) — dùng cố định theo thực thể
export const SERIES_1 = "#257de0";
export const SERIES_2 = "#f47230";
const GRID = "#eef0f3";
const AXIS_TEXT = { fontSize: 12, fill: "#64748b" };
const nf = new Intl.NumberFormat("vi-VN");

const TooltipBox = ({ title, rows }: { title: string; rows: { label: string; value: string; color?: string }[] }) => (
  <div className="min-w-[180px] rounded-lg bg-white px-3 py-2 text-[13px] shadow-lg ring-1 ring-slate-200">
    <div className="mb-1 font-semibold text-slate-900">{title}</div>
    {rows.map((r) => (
      <div key={r.label} className="flex items-center justify-between gap-4 py-0.5">
        <span className="flex items-center gap-2 text-slate-500">
          {r.color && <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: r.color }} />}
          {r.label}
        </span>
        <span className="font-semibold tabular-nums text-slate-900">{r.value}</span>
      </div>
    ))}
  </div>
);

type TrendPoint = ReportSummary["trend"]["points"][number];

export function AttendanceTrendChart({ points }: { points: TrendPoint[] }) {
  if (!points.length) return <Empty text="Không có dữ liệu chấm công trong kỳ" />;
  return (
    <ResponsiveContainer width="100%" height={300}>
      <BarChart data={points} margin={{ top: 8, right: 8, left: -8, bottom: 0 }} barCategoryGap="25%">
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" tick={AXIS_TEXT} tickLine={false} axisLine={{ stroke: "#cbd5e1" }} minTickGap={8} />
        <YAxis tick={AXIS_TEXT} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip
          cursor={{ fill: "rgba(148,163,184,0.12)" }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0].payload as TrendPoint;
            return (
              <TooltipBox
                title={p.label}
                rows={[
                  { label: "Đúng giờ", value: nf.format(p.onTime), color: SERIES_1 },
                  { label: "Đi muộn", value: nf.format(p.late), color: SERIES_2 },
                  { label: "Về sớm", value: nf.format(p.early) },
                  { label: "Thiếu giờ ra", value: nf.format(p.noCheckout) },
                  { label: "Tỷ lệ chấm công", value: p.rate === null ? "—" : `${nf.format(p.rate)}%` },
                ]}
              />
            );
          }}
        />
        <Legend iconType="square" iconSize={10} wrapperStyle={{ fontSize: 12, color: "#475569" }} />
        <Bar dataKey="onTime" name="Đúng giờ" stackId="a" fill={SERIES_1} stroke="#fff" strokeWidth={1} />
        <Bar dataKey="late" name="Đi muộn" stackId="a" fill={SERIES_2} stroke="#fff" strokeWidth={1} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function LeaveTypeChart({ data }: { data: ReportSummary["leaveByType"] }) {
  const rows = data
    .filter((d) => d.approvedHours > 0)
    .map((d) => ({ ...d, label: LEAVE_LABEL[d.type] ?? d.type }));
  if (!rows.length) return <Empty text="Không có giờ nghỉ được duyệt trong kỳ" />;
  return (
    <ResponsiveContainer width="100%" height={Math.max(160, rows.length * 38 + 20)}>
      <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 56, left: 8, bottom: 0 }} barCategoryGap="28%">
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="label" width={86} tick={AXIS_TEXT} tickLine={false} axisLine={false} />
        <Tooltip
          cursor={{ fill: "rgba(148,163,184,0.12)" }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0].payload as (typeof rows)[number];
            return (
              <TooltipBox
                title={p.label}
                rows={[
                  { label: "Giờ đã duyệt", value: nf.format(p.approvedHours) },
                  { label: "Đơn đã duyệt", value: nf.format(p.approvedRequests) },
                  { label: "Đơn chờ duyệt", value: nf.format(p.pendingRequests) },
                ]}
              />
            );
          }}
        />
        <Bar dataKey="approvedHours" name="Giờ đã duyệt" fill={SERIES_1} radius={[0, 4, 4, 0]}>
          <LabelList
            dataKey="approvedHours"
            position="right"
            formatter={(v: number) => `${nf.format(v)}h`}
            style={{ fontSize: 12, fill: "#334155", fontWeight: 600 }}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function HeadcountChart({ data }: { data: ReportSummary["headcount"] }) {
  if (!data.length) return <Empty text="Không có nhân sự trong phạm vi lọc" />;
  const showTMP = data.some((d) => d.TMP > 0);
  const showTBD = data.some((d) => d.TBD > 0);
  return (
    <ResponsiveContainer width="100%" height={Math.max(180, data.length * 30 + 40)}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 40, left: 8, bottom: 0 }} barCategoryGap="24%">
        <XAxis type="number" hide />
        <YAxis
          type="category"
          dataKey="department"
          width={150}
          tick={AXIS_TEXT}
          tickLine={false}
          axisLine={false}
          tickFormatter={(v: string) => (v.length > 22 ? `${v.slice(0, 21)}…` : v)}
        />
        <Tooltip
          cursor={{ fill: "rgba(148,163,184,0.12)" }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0].payload as ReportSummary["headcount"][number];
            return (
              <TooltipBox
                title={p.department}
                rows={[
                  { label: "TBD", value: nf.format(p.TBD), color: SERIES_1 },
                  { label: "TMP", value: nf.format(p.TMP), color: SERIES_2 },
                  { label: "Tổng", value: nf.format(p.total) },
                ]}
              />
            );
          }}
        />
        {showTBD && showTMP && (
          <Legend iconType="square" iconSize={10} wrapperStyle={{ fontSize: 12, color: "#475569" }} />
        )}
        {showTBD && (
          <Bar dataKey="TBD" name="TBD" stackId="h" fill={SERIES_1} stroke="#fff" strokeWidth={1} radius={showTMP ? 0 : [0, 4, 4, 0]}>
            {!showTMP && <LabelList dataKey="total" position="right" style={{ fontSize: 12, fill: "#334155", fontWeight: 600 }} />}
          </Bar>
        )}
        {showTMP && (
          <Bar dataKey="TMP" name="TMP" stackId="h" fill={SERIES_2} stroke="#fff" strokeWidth={1} radius={[0, 4, 4, 0]}>
            <LabelList dataKey="total" position="right" style={{ fontSize: 12, fill: "#334155", fontWeight: 600 }} />
          </Bar>
        )}
      </BarChart>
    </ResponsiveContainer>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="flex h-[200px] items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-400">
      {text}
    </div>
  );
}

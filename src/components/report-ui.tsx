// Đặt tại: components/report-ui.tsx  (import: "@/components/report-ui")
import React from "react";

export const StatCard = ({
  label,
  value,
  icon,
  tone,
  footer,
}: {
  label: string;
  value: React.ReactNode;
  icon: React.ReactNode;
  tone: string; // class cho ô icon, ví dụ "bg-sky-50 text-sky-600"
  footer?: React.ReactNode;
}) => (
  <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-5">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="text-[13px] font-semibold text-slate-500">{label}</div>
        <div className="mt-1 text-3xl font-bold text-slate-900">{value}</div>
      </div>
      <div
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tone}`}
      >
        {icon}
      </div>
    </div>
    {footer && (
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
        {footer}
      </div>
    )}
  </div>
);

export const SectionCard = ({
  icon,
  title,
  subtitle,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) => (
  <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-6">
    <div className="mb-4 flex items-center gap-3">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-[#ff511a]">
        {icon}
      </div>
      <div>
        <h3 className="m-0 text-base font-bold text-slate-900 sm:text-lg">
          {title}
        </h3>
        {subtitle && <p className="m-0 text-xs text-slate-500">{subtitle}</p>}
      </div>
    </div>
    {children}
  </div>
);

export const ReportSkeleton = () => (
  <div className="animate-pulse space-y-4 sm:space-y-6">
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {[...Array(4)].map((_, i) => (
        <div key={i} className="h-[116px] rounded-2xl bg-slate-100" />
      ))}
    </div>
    <div className="h-80 rounded-2xl bg-slate-100" />
    <div className="h-96 rounded-2xl bg-slate-100" />
  </div>
);

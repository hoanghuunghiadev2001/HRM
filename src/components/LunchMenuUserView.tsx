/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import React, { useEffect, useState } from "react";
import { Skeleton } from "antd";
import {
  Building2,
  CalendarDays,
  Cake,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Utensils,
} from "lucide-react";
import dayjs from "dayjs";
import weekOfYear from "dayjs/plugin/weekOfYear";
import { buildMenuItems } from "@/lib/lunch-menu";

dayjs.extend(weekOfYear);

const DAYS_OF_WEEK = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];
type Brand = "TBD" | "TMP";

const BRAND_INFO: Record<
  Brand,
  { label: string; short: string; note: string }
> = {
  TBD: {
    label: "Toyota Bình Dương",
    short: "Bình Dương (TBD)",
    note: "Chỉ áp dụng cho Trụ sở chính Toyota Bình Dương",
  },
  TMP: {
    label: "Toyota Mỹ Phước",
    short: "Mỹ Phước (TMP)",
    note: "Chỉ áp dụng cho chi nhánh Toyota Mỹ Phước",
  },
};

const formatWeekRange = (start: dayjs.Dayjs, end: dayjs.Dayjs) => {
  if (start.month() === end.month()) {
    return `${start.format("D")} – ${end.format("D")} tháng ${end.format("M")}, ${end.year()}`;
  }
  return `${start.format("D/M")} – ${end.format("D/M")}, ${end.year()}`;
};

// Nội dung 1 ngày — dùng chung cho cả cột desktop lẫn panel mobile
const DayContent = ({ menu }: { menu: any }) => {
  const items = buildMenuItems(menu);

  // Chưa có dòng nào, hoặc có dòng nhưng không nhập món nào
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-10 text-slate-300">
        <Utensils size={28} />
        <span className="text-[13px] text-slate-400">Chưa cập nhật</span>
      </div>
    );
  }

  const mains = items.filter((i) => i.key !== "dessert");
  const dessert = items.find((i) => i.key === "dessert");

  return (
    <div className="space-y-2.5">
      {mains.map(({ key, label, value }) => (
        <div
          key={key}
          className="rounded-xl bg-slate-50 px-3.5 py-2.5 ring-1 ring-slate-100"
        >
          <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            {label}
          </span>
          <span className="mt-0.5 block break-words text-sm font-medium leading-snug text-slate-800">
            {value}
          </span>
        </div>
      ))}
      {dessert && (
        <div className="rounded-xl bg-orange-50 px-3.5 py-2.5 ring-1 ring-orange-100">
          <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-[#ff511a]">
            <Cake size={12} />
            {dessert.label}
          </span>
          <span className="mt-0.5 block break-words text-sm font-medium leading-snug text-slate-800">
            {dessert.value}
          </span>
        </div>
      )}
    </div>
  );
};

export const LunchMenuUserView = ({
  defaultBrand = "TBD",
}: {
  defaultBrand?: Brand;
}) => {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewDate, setViewDate] = useState(dayjs());
  const [brand, setBrand] = useState<Brand>(defaultBrand);

  // Ngày đang chọn trên mobile — mặc định là hôm nay nếu đang xem tuần hiện tại
  const [mobileDayIdx, setMobileDayIdx] = useState(() => {
    const today = dayjs().day(); // 0 = CN, 1 = T2 ... 6 = T7
    return today >= 1 && today <= 6 ? today - 1 : 0;
  });

  const currentWeek = viewDate.week();
  const currentYear = viewDate.year();
  const isCurrentWeek = viewDate.isSame(dayjs(), "week");
  const weekStart = viewDate.day(1);
  const weekEnd = viewDate.day(6);

  useEffect(() => {
    let cancelled = false; // tránh race khi đổi tuần/brand nhanh
    setLoading(true);
    fetch(
      `/api/lunch-menu?week=${currentWeek}&year=${currentYear}&brand=${brand}`,
    )
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return;
        setData(Array.isArray(json) ? json : []);
        setLoading(false);
      })
      .catch(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [currentWeek, currentYear, brand]);

  const handlePrevWeek = () => setViewDate(viewDate.subtract(1, "week"));
  const handleNextWeek = () => setViewDate(viewDate.add(1, "week"));
  const handleCurrentWeek = () => setViewDate(dayjs());

  const getMenuByDay = (dayName: string) =>
    data.find(
      (item) =>
        item.dayOfWeek.includes(dayName) || dayName.includes(item.dayOfWeek),
    );

  if (loading && data.length === 0) {
    return (
      <div className="mx-auto w-full max-w-[1400px]">
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200/70 sm:p-10">
          <Skeleton active round paragraph={{ rows: 8 }} />
        </div>
      </div>
    );
  }

  const mIdx = mobileDayIdx;
  const mDay = DAYS_OF_WEEK[mIdx];
  const mDate = viewDate.day(mIdx + 1);
  const mIsToday = isCurrentWeek && dayjs().isSame(mDate, "day");

  return (
    <div className="mx-auto w-full max-w-[1400px]">
      {/* ================= Header ================= */}
      <div className="mb-4 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70 sm:mb-6">
        <div className="h-1 bg-gradient-to-r from-[#ff511a] via-[#ff8a4c] to-[#ffc107]" />
        <div className="flex flex-col gap-4 p-4 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
          {/* Tuần */}
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff511a] to-[#ff8a4c] text-white shadow-lg shadow-orange-500/25">
              <Utensils size={22} />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="m-0 text-xl font-bold text-slate-900 sm:text-2xl">
                Thực đơn tuần {currentWeek}
              </h1>
              <p className="m-0 mt-0.5 inline-flex items-center gap-1.5 text-sm text-slate-500">
                <CalendarDays size={14} />
                {formatWeekRange(weekStart, weekEnd)}
              </p>
            </div>
          </div>

          {/* Điều khiển */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Chọn chi nhánh */}
            <div className="grid flex-1 grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 sm:flex-none">
              {(["TBD", "TMP"] as Brand[]).map((b) => (
                <button
                  key={b}
                  onClick={() => setBrand(b)}
                  className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition sm:px-4 sm:text-[13px] ${
                    brand === b
                      ? "bg-white text-[#ff511a] shadow"
                      : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {BRAND_INFO[b].short}
                </button>
              ))}
            </div>

            {/* Chuyển tuần */}
            <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
              <button
                onClick={handlePrevWeek}
                aria-label="Tuần trước"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-white hover:shadow active:scale-95"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                onClick={handleCurrentWeek}
                disabled={isCurrentWeek}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-slate-600 transition hover:bg-white hover:shadow disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:shadow-none"
              >
                <RotateCcw size={13} />
                Tuần này
              </button>
              <button
                onClick={handleNextWeek}
                aria-label="Tuần sau"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-white hover:shadow active:scale-95"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-500 sm:px-6">
          <Building2 size={14} className="shrink-0 text-slate-400" />
          <span>
            <b className="font-semibold text-slate-700">
              {BRAND_INFO[brand].label}
            </b>{" "}
            · {BRAND_INFO[brand].note}
          </span>
        </div>
      </div>

      {/* ================= Desktop / tablet: lưới ngày ================= */}
      <div
        className={`hidden gap-3 transition-opacity md:grid md:grid-cols-3 lg:grid-cols-6 ${
          loading ? "opacity-50" : "opacity-100"
        }`}
      >
        {DAYS_OF_WEEK.map((day, idx) => {
          const menu = getMenuByDay(day);
          const date = viewDate.day(idx + 1);
          const isToday = isCurrentWeek && dayjs().isSame(date, "day");

          return (
            <div
              key={day}
              className={`flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ${
                isToday
                  ? "ring-2 ring-[#ff511a] shadow-orange-500/10"
                  : "ring-1 ring-slate-200/70"
              }`}
            >
              <div
                className={`px-4 py-3 text-center ${
                  isToday
                    ? "bg-gradient-to-br from-[#ff511a] to-[#ff8a4c] text-white"
                    : "border-b border-slate-100 bg-slate-50"
                }`}
              >
                <span className="block text-[15px] font-bold">{day}</span>
                <span
                  className={`block text-xs ${
                    isToday ? "text-white/80" : "text-slate-400"
                  }`}
                >
                  {date.format("DD/MM")}
                </span>
                {isToday && (
                  <span className="mt-1 inline-block rounded-full bg-white/25 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
                    Hôm nay
                  </span>
                )}
              </div>
              <div className="flex-1 p-3">
                <DayContent menu={menu} />
              </div>
            </div>
          );
        })}
      </div>

      {/* ================= Mobile: chọn ngày + 1 thẻ ================= */}
      <div className="md:hidden">
        <div className="-mx-3 mb-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {DAYS_OF_WEEK.map((day, idx) => {
            const date = viewDate.day(idx + 1);
            const isToday = isCurrentWeek && dayjs().isSame(date, "day");
            const active = idx === mIdx;
            return (
              <button
                key={day}
                onClick={() => setMobileDayIdx(idx)}
                className={`relative flex min-w-[64px] shrink-0 flex-col items-center rounded-xl px-3 py-2 transition active:scale-95 ${
                  active
                    ? "bg-[#ff511a] text-white shadow-lg shadow-orange-500/30"
                    : "bg-white text-slate-600 ring-1 ring-slate-200"
                }`}
              >
                <span className="text-[11px] font-medium">{day}</span>
                <span className="text-base font-bold leading-tight">
                  {date.format("DD")}
                </span>
                {isToday && (
                  <span
                    className={`absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full ${
                      active ? "bg-white" : "bg-[#ff511a]"
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        <div
          className={`overflow-hidden rounded-2xl bg-white shadow-sm transition-opacity ${
            mIsToday ? "ring-2 ring-[#ff511a]" : "ring-1 ring-slate-200/70"
          } ${loading ? "opacity-50" : "opacity-100"}`}
        >
          <div
            className={`flex items-center justify-between px-4 py-3 ${
              mIsToday
                ? "bg-gradient-to-br from-[#ff511a] to-[#ff8a4c] text-white"
                : "border-b border-slate-100 bg-slate-50"
            }`}
          >
            <div>
              <span className="block text-base font-bold">{mDay}</span>
              <span
                className={`block text-xs ${
                  mIsToday ? "text-white/80" : "text-slate-400"
                }`}
              >
                {mDate.format("DD/MM/YYYY")}
              </span>
            </div>
            {mIsToday && (
              <span className="rounded-full bg-white/25 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide">
                Hôm nay
              </span>
            )}
          </div>
          <div className="p-3">
            <DayContent menu={getMenuByDay(mDay)} />
          </div>
        </div>
      </div>
    </div>
  );
};

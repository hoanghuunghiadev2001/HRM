/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Skeleton } from "antd";
import { ArrowRight, CalendarDays, Utensils } from "lucide-react";
import dayjs from "dayjs";
import weekOfYear from "dayjs/plugin/weekOfYear";
import { buildMenuItems } from "@/lib/lunch-menu";

dayjs.extend(weekOfYear);

const DAYS_OF_WEEK = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];
type Brand = "TBD" | "TMP";

interface Props {
  /** Đường dẫn tới trang thực đơn đầy đủ */
  href?: string;
  /** Chi nhánh của nhân viên đang đăng nhập */
  brand?: Brand;
}

export default function LunchMenuWidget({
  href = "/lunch-menu",
  brand = "TBD",
}: Props) {
  // Chủ nhật không có thực đơn -> hiển thị thứ 2 hôm sau
  const target = dayjs().day() === 0 ? dayjs().add(1, "day") : dayjs();
  const isToday = target.isSame(dayjs(), "day");
  const dayName = DAYS_OF_WEEK[target.day() - 1];
  const week = target.week();
  const year = target.year();

  const [menu, setMenu] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); // hiện skeleton khi đổi brand/ngày, tránh nháy dữ liệu cũ
    fetch(`/api/lunch-menu?week=${week}&year=${year}&brand=${brand}`)
      .then((res) => res.json())
      .then((json: any[]) => {
        if (cancelled) return;
        const list = Array.isArray(json) ? json : [];
        const found = list.find(
          (item) =>
            item.dayOfWeek.includes(dayName) ||
            dayName.includes(item.dayOfWeek),
        );
        setMenu(found ?? null);
      })
      .catch(() => !cancelled && setMenu(null))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [week, year, dayName, brand]);

  const items = useMemo(() => buildMenuItems(menu), [menu]);

  return (
    <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70">
      {/* Thanh nhấn màu thương hiệu */}
      <div className="h-1 w-full bg-gradient-to-r from-[#ff511a] via-[#ff8a4c] to-[#ffc107]" />

      <div className="p-4 sm:p-5">
        <header className="mb-4 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff511a] to-[#ff8a4c] text-white shadow-lg shadow-orange-500/25">
              <Utensils size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="m-0 truncate text-base font-bold text-slate-900 sm:text-lg">
                Thực đơn {isToday ? "hôm nay" : "ngày mai"}
              </h3>
              <p className="m-0 mt-0.5 inline-flex items-center gap-1.5 text-xs text-slate-500">
                <CalendarDays size={12} />
                {dayName}, {target.format("DD/MM/YYYY")}
              </p>
            </div>
          </div>

          <Link
            href={href}
            className="group inline-flex shrink-0 items-center gap-1 rounded-full bg-orange-50 px-3 py-1.5 text-xs font-semibold text-[#ff511a] transition hover:bg-[#ff511a] hover:text-white sm:text-[13px]"
          >
            <span className="hidden sm:inline">Xem cả tuần</span>
            <span className="sm:hidden">Cả tuần</span>
            <ArrowRight
              size={14}
              className="transition-transform group-hover:translate-x-0.5"
            />
          </Link>
        </header>

        {loading ? (
          <Skeleton active paragraph={{ rows: 3 }} title={false} />
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-200 py-8 text-slate-400">
            <Utensils size={28} />
            <span className="text-sm">Chưa cập nhật thực đơn</span>
          </div>
        ) : (
          <dl className="m-0 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map(({ key, label, value }) => (
              <div
                key={key}
                className="rounded-xl bg-slate-50 px-4 py-3 ring-1 ring-slate-100 transition hover:bg-orange-50/60 hover:ring-orange-100"
              >
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  {label}
                </dt>
                <dd className="m-0 mt-1 break-words text-sm font-medium leading-snug text-slate-800">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}

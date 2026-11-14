/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertCircle,
  ArrowUpRight,
  BadgeCheck,
  Briefcase,
  Calendar,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Printer,
  ShieldCheck,
  TrendingUp,
  User,
  Wallet,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { Button, DatePicker, Input, Modal, message } from "antd";
import dayjs from "dayjs";

/* ─────────────────────────── Format ─────────────────────────── */
const fmt = (v: number) =>
  new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(v ?? 0);

const short = (v: number) => {
  if (!v) return "0";
  if (Math.abs(v) >= 1_000_000_000)
    return (v / 1_000_000_000).toFixed(1) + " tỷ";
  if (Math.abs(v) >= 1_000_000) return Math.round(v / 1_000_000) + " tr";
  return Math.round(v / 1_000) + "k";
};

const MASK = "••••••";

/* ─────────────────────────── Schema sections ─────────────────────────── */
const SALARY_SECTIONS = [
  {
    key: "fixed",
    label: "Lương cố định",
    color: "indigo",
    fields: [
      { key: "baseSalary", label: "Lương cơ bản (BHXH + PC)" },
      { key: "efficiencySalary", label: "Lương hiệu quả" },
      { key: "salary70", label: "Lương 70%" },
    ],
  },
  {
    key: "allowance",
    label: "Phụ cấp",
    color: "violet",
    fields: [
      { key: "phoneAllowance", label: "Phụ cấp điện thoại" },
      { key: "seniorityAllowance", label: "Phụ cấp thâm niên" },
      { key: "mealAllowance", label: "Phụ cấp ăn ca" },
      { key: "maternityAllowance", label: "Phụ cấp thai sản" },
      { key: "houseAllowance", label: "Phụ cấp thuê nhà" },
    ],
  },
  {
    key: "productivity",
    label: "Năng suất",
    color: "sky",
    fields: [
      { key: "productivitySalary", label: "Lương năng suất" },
      { key: "productivityOther", label: "Năng suất khác" },
      { key: "productivitySCC", label: "Năng suất SCC" },
      { key: "productivityPaint", label: "Năng suất sơn" },
      { key: "productivityAccessory", label: "Năng suất phụ kiện" },
      { key: "productivityParts", label: "Năng suất phụ tùng" },
    ],
  },
  {
    key: "bonus",
    label: "Thưởng & cộng thêm",
    color: "emerald",
    fields: [
      { key: "bonusDay10", label: "Thưởng ngày 10" },
      { key: "bonusDay25", label: "Thưởng ngày 25" },
      { key: "bonus", label: "Thưởng" },
      { key: "otherWork", label: "Công việc khác" },
      { key: "salaryAdjust", label: "Điều chỉnh lương" },
      { key: "otherIncome", label: "Thu nhập khác" },
    ],
  },
  {
    key: "overtime",
    label: "Tăng ca",
    color: "amber",
    fields: [
      { key: "overtime15", label: "Giờ tăng ca x1.5" },
      { key: "overtime2", label: "Giờ tăng ca x2" },
      { key: "overtime3", label: "Giờ tăng ca x3" },
      { key: "overtime", label: "Tiền tăng ca (tổng)" },
    ],
  },
  {
    key: "deduction",
    label: "Khấu trừ",
    color: "rose",
    negative: true,
    fields: [
      { key: "salaryDeduction", label: "Trừ lương đầu kỳ" },
      { key: "insuranceDeduction", label: "BHXH-YT (9.5%)" },
      { key: "unemploymentInsu", label: "BHTN (1%)" },
      { key: "unionFee", label: "Công đoàn phí" },
      { key: "advancePayment", label: "Tạm ứng" },
      { key: "socialWorkDeduction", label: "KT bảo hiểm xã hội" },
      { key: "healthCardDeduction", label: "Thẻ sức khỏe" },
      { key: "insuranceArrears", label: "Nợ BHXH" },
      { key: "taxCompensation", label: "Bù thuế" },
      { key: "taxTNCN", label: "Thuế TNCN" },
      { key: "phoneDeduction", label: "Khấu trừ điện thoại" },
      { key: "taxRefund", label: "Hoàn thuế" },
      { key: "salaryDeductionFinal", label: "Trừ lương cuối kỳ" },
    ],
  },
  {
    key: "payment",
    label: "Thanh toán",
    color: "blue",
    noTotal: true,
    fields: [
      { key: "totalGross", label: "Tổng lương Gross (1)" },
      { key: "totalNet", label: "Tổng lương Net (2)" },
      { key: "firstReceived", label: "Đã nhận lần 1" },
      { key: "actualReceived", label: "Nhận lần 2" },
      { key: "bonusReceived", label: "Đã nhận thưởng" },
    ],
  },
] as const;

type Section = (typeof SALARY_SECTIONS)[number];

const COLOR: Record<
  string,
  { bg: string; text: string; dot: string; badge: string }
> = {
  indigo: {
    bg: "bg-indigo-50/60",
    text: "text-indigo-700",
    dot: "bg-indigo-400",
    badge: "bg-indigo-100 text-indigo-700",
  },
  violet: {
    bg: "bg-violet-50/60",
    text: "text-violet-700",
    dot: "bg-violet-400",
    badge: "bg-violet-100 text-violet-700",
  },
  sky: {
    bg: "bg-sky-50/60",
    text: "text-sky-700",
    dot: "bg-sky-400",
    badge: "bg-sky-100 text-sky-700",
  },
  emerald: {
    bg: "bg-emerald-50/60",
    text: "text-emerald-700",
    dot: "bg-emerald-400",
    badge: "bg-emerald-100 text-emerald-700",
  },
  amber: {
    bg: "bg-amber-50/60",
    text: "text-amber-700",
    dot: "bg-amber-400",
    badge: "bg-amber-100 text-amber-700",
  },
  rose: {
    bg: "bg-rose-50/60",
    text: "text-rose-600",
    dot: "bg-rose-400",
    badge: "bg-rose-100 text-rose-600",
  },
  blue: {
    bg: "bg-blue-50/60",
    text: "text-blue-700",
    dot: "bg-blue-500",
    badge: "bg-blue-100 text-blue-700",
  },
};

const val = (salary: any, key: string): number => Number(salary?.[key] ?? 0);

/* ─────────────────────────── Nhỏ dùng lại ─────────────────────────── */
const TypeTag = ({ type }: { type: string }) => (
  <span
    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
      type === "MANAGER"
        ? "bg-violet-50 text-violet-700"
        : "bg-slate-100 text-slate-600"
    }`}
  >
    {type}
  </span>
);

const Card = ({
  className = "",
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) => (
  <div
    className={`rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70 ${className}`}
  >
    {children}
  </div>
);

/* ─────────────────────────── Khối chi tiết theo nhóm ─────────────────────────── */
function SectionBlock({
  section,
  salary,
  money,
}: {
  section: Section;
  salary: any;
  money: (v: number) => string;
}) {
  const [open, setOpen] = useState(true);
  const c = COLOR[section.color] ?? COLOR.indigo;
  const negative = "negative" in section && section.negative;
  const noTotal = "noTotal" in section && section.noTotal;

  const hasAny = section.fields.some((f) => val(salary, f.key) !== 0);
  if (!hasAny && section.key !== "payment") return null;

  const total = section.fields.reduce((acc, f) => {
    const v = val(salary, f.key);
    return acc + (negative && f.key !== "taxRefund" ? -v : v);
  }, 0);

  return (
    <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200/70">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-slate-50 sm:px-5"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className={`h-2 w-2 shrink-0 rounded-full ${c.dot}`} />
          <span className="truncate text-sm font-semibold text-slate-800">
            {section.label}
          </span>
          {!noTotal && total !== 0 && (
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${c.badge}`}
            >
              {negative && total < 0 ? "−" : ""}
              {money(Math.abs(total)) === MASK ? MASK : short(Math.abs(total))}
            </span>
          )}
        </div>
        <ChevronDown
          size={16}
          className={`shrink-0 text-slate-400 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0 }}
            animate={{ height: "auto" }}
            exit={{ height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className={`px-3 pb-3 pt-1 sm:px-5 sm:pb-4 ${c.bg}`}>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {section.fields.map((f) => {
                  const v = val(salary, f.key);
                  const isNeg = negative && f.key !== "taxRefund";
                  const isRefund = f.key === "taxRefund";
                  const textCls =
                    isNeg && v > 0
                      ? "text-rose-600 font-semibold"
                      : isRefund && v > 0
                        ? "text-emerald-600 font-semibold"
                        : v > 0
                          ? `${c.text} font-semibold`
                          : "text-slate-300";
                  return (
                    <div
                      key={f.key}
                      className="flex items-center justify-between gap-3 rounded-xl bg-white px-3.5 py-2.5 ring-1 ring-slate-100"
                    >
                      <span className="text-xs leading-tight text-slate-500">
                        {f.label}
                      </span>
                      <span
                        className={`whitespace-nowrap text-sm tabular-nums ${textCls}`}
                      >
                        {v > 0 ? (isNeg ? "−" : isRefund ? "+" : "") : ""}
                        {money(Math.abs(v))}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ─────────────────────────── Phiếu in PDF (ẩn, style inline hex) ─────────────────────────── */
// html2canvas không đọc được màu oklch của Tailwind v4 nên phiếu in dùng style inline.
function PrintSlip({
  salary,
  innerRef,
}: {
  salary: any;
  innerRef: React.RefObject<HTMLDivElement | null>;
}) {
  const net = val(salary, "firstReceived") + val(salary, "actualReceived");
  const th: React.CSSProperties = {
    background: "#f1f5f9",
    padding: "8px 12px",
    textAlign: "left",
    fontSize: 13,
    fontWeight: 700,
    color: "#0f172a",
  };
  const td: React.CSSProperties = {
    padding: "6px 12px",
    fontSize: 13,
    borderBottom: "1px solid #f1f5f9",
    color: "#334155",
  };
  return (
    <div
      ref={innerRef}
      style={{
        position: "fixed",
        left: -10000,
        top: 0,
        width: 794,
        padding: 32,
        background: "#ffffff",
        fontFamily: "Arial, Helvetica, sans-serif",
        color: "#0f172a",
      }}
    >
      <div
        style={{
          background: "#0f2342",
          color: "#fff",
          borderRadius: 12,
          padding: "20px 24px",
        }}
      >
        <div style={{ fontSize: 12, opacity: 0.7 }}>PHIẾU LƯƠNG</div>
        <div style={{ fontSize: 24, fontWeight: 700, marginTop: 2 }}>
          Tháng {salary.month}/{salary.year}
        </div>
        <div style={{ fontSize: 13, marginTop: 8, opacity: 0.9 }}>
          {salary.fullName} · {salary.employeeCode} · {salary.position ?? "—"} ·{" "}
          {salary.workingDays ?? 0} ngày công
        </div>
      </div>

      <div
        style={{
          margin: "16px 0",
          padding: "14px 18px",
          borderRadius: 12,
          background: "#fff7ed",
          border: "1px solid #fed7aa",
        }}
      >
        <div style={{ fontSize: 12, color: "#9a3412" }}>Thực nhận cả tháng</div>
        <div style={{ fontSize: 26, fontWeight: 700, color: "#c2410c" }}>
          {fmt(net)}
        </div>
      </div>

      {SALARY_SECTIONS.map((s) => {
        const negative = "negative" in s && s.negative;
        const rows = s.fields.filter(
          (f) => val(salary, f.key) !== 0 || s.key === "payment",
        );
        if (!rows.length) return null;
        return (
          <table
            key={s.key}
            style={{
              width: "100%",
              borderCollapse: "collapse",
              marginBottom: 12,
            }}
          >
            <thead>
              <tr>
                <th style={th} colSpan={2}>
                  {s.label}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((f) => {
                const v = val(salary, f.key);
                const neg = negative && f.key !== "taxRefund" && v > 0;
                return (
                  <tr key={f.key}>
                    <td style={td}>{f.label}</td>
                    <td
                      style={{
                        ...td,
                        textAlign: "right",
                        fontWeight: 600,
                        color: neg ? "#dc2626" : "#0f172a",
                      }}
                    >
                      {neg ? "−" : ""}
                      {fmt(Math.abs(v))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        );
      })}
    </div>
  );
}

/* ─────────────────────────── Drawer chi tiết ─────────────────────────── */
function SalaryDetailDrawer({
  salary,
  onClose,
  money,
}: {
  salary: any;
  onClose: () => void;
  money: (v: number) => string;
}) {
  const printRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [sending, setSending] = useState(false);

  const totalNet = val(salary, "firstReceived") + val(salary, "actualReceived");

  // Khoá cuộn nền + đóng bằng phím Esc
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const handleDownloadPDF = async () => {
    if (!printRef.current) return;
    setExporting(true);
    try {
      // Nạp thư viện nặng khi cần → trang tải nhanh hơn
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import("html2canvas"),
        import("jspdf"),
      ]);
      const canvas = await html2canvas(printRef.current, {
        scale: 2,
        backgroundColor: "#ffffff",
      });
      const pdf = new jsPDF("p", "mm", "a4");
      const pw = pdf.internal.pageSize.getWidth();
      const ph = pdf.internal.pageSize.getHeight();
      const imgH = (canvas.height * pw) / canvas.width;
      const img = canvas.toDataURL("image/png");

      let left = imgH;
      let pos = 0;
      pdf.addImage(img, "PNG", 0, pos, pw, imgH);
      left -= ph;
      while (left > 0) {
        pos -= ph;
        pdf.addPage();
        pdf.addImage(img, "PNG", 0, pos, pw, imgH);
        left -= ph;
      }
      pdf.save(`PhieuLuong-T${salary.month}-${salary.year}.pdf`);
    } catch (e) {
      console.error(e);
      message.error("Không thể xuất PDF");
    } finally {
      setExporting(false);
    }
  };

  const handleReviewRequest = async () => {
    if (!reason.trim()) {
      message.warning("Vui lòng nhập lý do");
      return;
    }
    setSending(true);
    try {
      const res = await fetch("/api/my-salary/request-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          month: salary.month,
          year: salary.year,
          reason: reason.trim(),
        }),
      });
      if (!res.ok) throw new Error("fail");
      message.success("Đã gửi yêu cầu rà soát");
      setReviewOpen(false);
      setReason("");
    } catch {
      message.error("Gửi yêu cầu thất bại");
    } finally {
      setSending(false);
    }
  };

  const infoChips = [
    { icon: <User size={12} />, val: salary.fullName },
    { icon: <Briefcase size={12} />, val: salary.position ?? "—" },
    {
      icon: <Calendar size={12} />,
      val: `${salary.workingDays ?? 0} ngày công`,
    },
  ];

  const infoGrid = [
    { label: "Mã nhân viên", value: salary.employeeCode },
    { label: "Ngạch", value: salary.grade ?? "—" },
    { label: "Bậc BHXH", value: salary.insuranceLevel ?? "—" },
    { label: "Loại hợp đồng", value: salary.contractType ?? "—" },
    {
      label: "Ngày ký HĐ",
      value: salary.contractDate
        ? new Date(salary.contractDate).toLocaleDateString("vi-VN")
        : "—",
    },
    { label: "Chưa chính thức", value: `${salary.notOfficial ?? 0} ngày` },
  ];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-sm md:items-center md:p-6"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", damping: 30, stiffness: 300 }}
        className="flex h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-slate-50 shadow-2xl md:h-[90vh] md:rounded-3xl"
      >
        {/* Handle (mobile) */}
        <div className="flex justify-center bg-[#0f2342] pt-2 md:hidden">
          <span className="h-1 w-10 rounded-full bg-white/30" />
        </div>

        {/* Header */}
        <div className="relative shrink-0 bg-gradient-to-r from-[#0f2342] via-[#16325f] to-[#7a2a14] px-4 pb-5 pt-4 sm:px-6">
          <div className="absolute inset-0 opacity-20 [background:radial-gradient(circle_at_20%_20%,#fff_0,transparent_40%)]" />
          <div className="relative">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15">
                  <BadgeCheck size={22} className="text-white" />
                </div>
                <div>
                  <p className="text-xs text-white/60">Phiếu lương</p>
                  <h2 className="m-0 text-lg font-bold leading-tight text-white">
                    Tháng {salary.month}/{salary.year}
                  </h2>
                </div>
              </div>
              <button
                onClick={onClose}
                aria-label="Đóng"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
              >
                <X size={16} className="text-white" />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {infoChips.map((item, i) => (
                <div
                  key={i}
                  className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1"
                >
                  <span className="text-white/60">{item.icon}</span>
                  <span className="text-xs text-white">{item.val}</span>
                </div>
              ))}
              <span
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  salary.type === "MANAGER"
                    ? "bg-violet-400/30 text-violet-100"
                    : "bg-slate-400/30 text-slate-100"
                }`}
              >
                {salary.type}
              </span>
            </div>

            <div className="mt-4 flex flex-col gap-3 rounded-2xl bg-white/10 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="mb-1 text-xs text-white/60">Thực nhận cả tháng</p>
                <p className="m-0 text-2xl font-bold text-white sm:text-3xl">
                  {money(totalNet)}
                </p>
                <p className="mt-1 text-xs text-white/50">
                  Lần 1: {money(val(salary, "firstReceived"))} · Còn lại:{" "}
                  {money(val(salary, "actualReceived"))}
                  {val(salary, "bonusReceived") > 0 && (
                    <span className="text-emerald-300">
                      {" "}
                      · Thưởng: +{money(val(salary, "bonusReceived"))}
                    </span>
                  )}
                </p>
              </div>
              <div className="flex gap-6 sm:block sm:space-y-2 sm:text-right">
                <div>
                  <p className="text-[11px] text-white/50">Tổng Gross</p>
                  <p className="m-0 text-sm font-semibold text-white/90">
                    {money(val(salary, "totalGross"))}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-white/50">Tổng khấu trừ</p>
                  <p className="m-0 text-sm font-semibold text-rose-300">
                    −{money(val(salary, "totalDeductions"))}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Body cuộn */}
        <div className="flex-1 overflow-y-auto overscroll-contain">
          <div className="space-y-3 p-3 sm:p-5">
            <Card className="p-4">
              <p className="mb-3 text-sm font-semibold text-slate-800">
                Thông tin nhân viên
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {infoGrid.map((f) => (
                  <div
                    key={f.label}
                    className="rounded-xl bg-slate-50 px-3 py-2.5"
                  >
                    <p className="m-0 text-[11px] font-semibold text-slate-400">
                      {f.label}
                    </p>
                    <p className="m-0 mt-0.5 break-words text-sm font-medium text-slate-800">
                      {f.value}
                    </p>
                  </div>
                ))}
              </div>
            </Card>

            {SALARY_SECTIONS.map((section) => (
              <SectionBlock
                key={section.key}
                section={section}
                salary={salary}
                money={money}
              />
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 gap-3 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
          <button
            onClick={handleDownloadPDF}
            disabled={exporting}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#ff511a] px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-orange-500/25 transition hover:bg-[#e8460f] active:scale-[0.98] disabled:opacity-60"
          >
            <Printer size={16} />
            {exporting ? "Đang xuất..." : "Tải PDF"}
          </button>
          <button
            onClick={() => setReviewOpen(true)}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-200 active:scale-[0.98]"
          >
            <AlertCircle size={16} />
            Yêu cầu rà soát
          </button>
        </div>
      </motion.div>

      <PrintSlip salary={salary} innerRef={printRef} />

      <Modal
        title="Yêu cầu rà soát lương"
        open={reviewOpen}
        onCancel={() => setReviewOpen(false)}
        onOk={handleReviewRequest}
        okText="Gửi yêu cầu"
        cancelText="Hủy"
        confirmLoading={sending}
        centered
        zIndex={1100}
      >
        <p className="mb-2 text-sm text-slate-500">
          Tháng {salary.month}/{salary.year} — mô tả khoản bạn thấy chưa đúng.
        </p>
        <Input.TextArea
          rows={4}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Nhập lý do yêu cầu rà soát"
          maxLength={500}
          showCount
        />
      </Modal>
    </motion.div>
  );
}

/* ─────────────────────────── Tooltip biểu đồ ─────────────────────────── */
const ChartTooltip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="rounded-xl bg-slate-900 px-3.5 py-2.5 text-sm text-white shadow-xl">
      <p className="mb-1 text-xs text-slate-400">Tháng {row.month}</p>
      <p className="m-0 font-bold">{fmt(row.totalMonthlyNet)}</p>
      <p className="m-0 mt-1 text-xs text-slate-400">
        Gross {fmt(row.totalGross)}
      </p>
      <p className="m-0 text-xs text-rose-300">−{fmt(row.totalDeductions)}</p>
    </div>
  );
};

/* ─────────────────────────── Trang chính ─────────────────────────── */
export default function SalaryDashboard() {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [selectedYear, setSelectedYear] = useState(dayjs().year());
  const [selectedSalary, setSelectedSalary] = useState<any>(null);
  const [chartType, setChartType] = useState<"area" | "bar">("area");
  const [hidden, setHidden] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const money = useCallback((v: number) => (hidden ? MASK : fmt(v)), [hidden]);
  const closeDrawer = useCallback(() => setSelectedSalary(null), []);

  useEffect(() => {
    let ignore = false;
    (async () => {
      setLoading(true);
      setError(false);
      try {
        const res = await fetch(`/api/my-salary/report?year=${selectedYear}`);
        if (!res.ok) throw new Error("Failed");
        const json = await res.json();
        if (!Array.isArray(json)) throw new Error("Bad format");
        const rows = json
          .map((d: any) => ({
            ...d,
            totalMonthlyNet:
              d.totalMonthlyNet ??
              Number(d.firstReceived ?? 0) + Number(d.actualReceived ?? 0),
            totalDeductions: Number(d.totalDeductions ?? 0),
            totalGross: Number(d.totalGross ?? 0),
          }))
          .sort((a: any, b: any) => a.month - b.month);
        if (!ignore) setData(rows);
      } catch (e) {
        console.error(e);
        if (!ignore) {
          setError(true);
          setData([]);
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    })();
    return () => {
      ignore = true;
    };
  }, [selectedYear, reloadKey]);

  const stats = useMemo(() => {
    if (!data.length)
      return { total: 0, avg: 0, deductions: 0, gross: 0, max: null as any };
    const total = data.reduce((s, d) => s + d.totalMonthlyNet, 0);
    const deductions = data.reduce((s, d) => s + d.totalDeductions, 0);
    const gross = data.reduce((s, d) => s + d.totalGross, 0);
    const max = data.reduce((a, b) =>
      b.totalMonthlyNet > a.totalMonthlyNet ? b : a,
    );
    return { total, avg: total / data.length, deductions, gross, max };
  }, [data]);

  const latest = data.length ? data[data.length - 1] : null;
  const maxNet = stats.max?.totalMonthlyNet ?? 0;

  return (
    <div className="mx-auto w-full max-w-[1200px] pb-8">
      {/* ── Hero ── */}
      <div className="relative mb-4 overflow-hidden rounded-2xl bg-gradient-to-r from-[#0f2342] via-[#16325f] to-[#ff511a] shadow-sm sm:mb-6">
        <div className="absolute inset-0 opacity-20 [background:radial-gradient(circle_at_20%_20%,#fff_0,transparent_40%)]" />
        <div className="relative flex flex-col gap-5 p-4 sm:flex-row sm:items-end sm:justify-between sm:p-8">
          <div className="min-w-0">
            <h2 className="m-0 text-lg font-bold text-white/90 sm:text-xl">
              Lương của tôi
            </h2>
            <p className="m-0 mt-3 text-xs text-white/60">
              {latest
                ? `Thực nhận kỳ gần nhất · Tháng ${latest.month}/${latest.year}`
                : `Chưa có kỳ lương năm ${selectedYear}`}
            </p>
            <p className="m-0 mt-1 break-words text-3xl font-bold text-white sm:text-4xl">
              {latest ? money(latest.totalMonthlyNet) : "—"}
            </p>
            {latest && (
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                <span className="rounded-full bg-white/15 px-3 py-1 text-white">
                  Gross {money(latest.totalGross)}
                </span>
                <span className="rounded-full bg-white/15 px-3 py-1 text-rose-200">
                  Khấu trừ −{money(latest.totalDeductions)}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <DatePicker
              picker="year"
              placeholder="Chọn năm"
              size="large"
              value={dayjs(`${selectedYear}-01-01`)}
              allowClear={false}
              inputReadOnly
              onChange={(date) => date && setSelectedYear(date.year())}
              className="flex-1 sm:w-32 sm:flex-none"
            />
            <button
              onClick={() => setHidden((h) => !h)}
              aria-label={hidden ? "Hiện số tiền" : "Ẩn số tiền"}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white transition hover:bg-white/25 active:scale-95"
            >
              {hidden ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>
      </div>

      {error && !data.length ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-white py-16 text-slate-500">
          <span className="text-sm">Không thể tải dữ liệu lương</span>
          <Button type="primary" onClick={() => setReloadKey((k) => k + 1)}>
            Thử lại
          </Button>
        </div>
      ) : loading && !data.length ? (
        <div className="animate-pulse space-y-4 sm:space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-28 rounded-2xl bg-slate-100" />
            ))}
          </div>
          <div className="h-72 rounded-2xl bg-slate-100" />
          <div className="h-80 rounded-2xl bg-slate-100" />
        </div>
      ) : (
        <div
          className={`space-y-4 transition-opacity sm:space-y-6 ${
            loading ? "opacity-60" : ""
          }`}
        >
          {/* ── Stats ── */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {[
              {
                label: "Tổng thực nhận",
                value: money(stats.total),
                foot: `${data.length} kỳ lương`,
                icon: <Wallet size={18} />,
                tone: "bg-orange-50 text-[#ff511a]",
              },
              {
                label: "Bình quân / tháng",
                value: money(stats.avg),
                foot: `Gross ${hidden ? MASK : short(stats.gross)}`,
                icon: <TrendingUp size={18} />,
                tone: "bg-blue-50 text-blue-600",
              },
              {
                label: "Tổng khấu trừ",
                value: money(stats.deductions),
                foot: "BHXH, thuế, khác",
                icon: <ShieldCheck size={18} />,
                tone: "bg-rose-50 text-rose-600",
              },
              {
                label: "Tháng cao nhất",
                value: stats.max ? `Tháng ${stats.max.month}` : "N/A",
                foot: stats.max ? money(stats.max.totalMonthlyNet) : "—",
                icon: <ArrowUpRight size={18} />,
                tone: "bg-emerald-50 text-emerald-600",
              },
            ].map((s) => (
              <Card key={s.label} className="p-3.5 sm:p-5">
                <div
                  className={`mb-3 flex h-9 w-9 items-center justify-center rounded-xl sm:h-10 sm:w-10 ${s.tone}`}
                >
                  {s.icon}
                </div>
                <p className="m-0 text-[12px] font-semibold text-slate-500 sm:text-[13px]">
                  {s.label}
                </p>
                <p className="m-0 mt-0.5 truncate text-base font-bold text-slate-900 sm:text-xl">
                  {s.value}
                </p>
                <p className="m-0 mt-1 truncate text-[11px] text-slate-400 sm:text-xs">
                  {s.foot}
                </p>
              </Card>
            ))}
          </div>

          {/* ── Biểu đồ ── */}
          <Card className="p-4 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="m-0 text-base font-bold text-slate-900 sm:text-lg">
                  Biến động thu nhập
                </h3>
                <p className="m-0 text-xs text-slate-500">
                  Thực nhận theo tháng năm {selectedYear}
                </p>
              </div>
              <div className="flex shrink-0 gap-1 rounded-xl bg-slate-100 p-1">
                {(["area", "bar"] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setChartType(t)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                      chartType === t
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-500 hover:text-slate-700"
                    }`}
                  >
                    {t === "area" ? "Đường" : "Cột"}
                  </button>
                ))}
              </div>
            </div>

            {data.length === 0 ? (
              <div className="flex h-48 items-center justify-center text-sm text-slate-400">
                Chưa có dữ liệu để vẽ biểu đồ
              </div>
            ) : (
              <>
                <div className="h-52 sm:h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    {chartType === "area" ? (
                      <AreaChart
                        data={data}
                        margin={{ top: 8, right: 8, left: 8, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient
                            id="gradNet"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop
                              offset="5%"
                              stopColor="#ff511a"
                              stopOpacity={0.25}
                            />
                            <stop
                              offset="95%"
                              stopColor="#ff511a"
                              stopOpacity={0}
                            />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="#f1f5f9"
                        />
                        <XAxis
                          dataKey="month"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "#94a3b8", fontSize: 11 }}
                          tickFormatter={(v) => `T${v}`}
                          dy={8}
                        />
                        <YAxis hide />
                        {!hidden && <Tooltip content={<ChartTooltip />} />}
                        <Area
                          type="monotone"
                          dataKey="totalGross"
                          stroke="#0f2342"
                          strokeWidth={1.5}
                          strokeDasharray="4 3"
                          fill="transparent"
                          dot={false}
                        />
                        <Area
                          type="monotone"
                          dataKey="totalMonthlyNet"
                          stroke="#ff511a"
                          strokeWidth={2.5}
                          fill="url(#gradNet)"
                          dot={{ fill: "#ff511a", r: 3, strokeWidth: 0 }}
                          activeDot={{ r: 5, fill: "#ff511a" }}
                        />
                      </AreaChart>
                    ) : (
                      <BarChart
                        data={data}
                        margin={{ top: 8, right: 8, left: 8, bottom: 0 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="#f1f5f9"
                        />
                        <XAxis
                          dataKey="month"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "#94a3b8", fontSize: 11 }}
                          tickFormatter={(v) => `T${v}`}
                          dy={8}
                        />
                        <YAxis hide />
                        {!hidden && (
                          <Tooltip
                            content={<ChartTooltip />}
                            cursor={{ fill: "#f8fafc" }}
                          />
                        )}
                        <Bar dataKey="totalMonthlyNet" radius={[6, 6, 0, 0]}>
                          {data.map((entry, i) => (
                            <Cell
                              key={i}
                              fill={
                                entry.totalMonthlyNet === maxNet
                                  ? "#ff511a"
                                  : "#cbd5e1"
                              }
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    )}
                  </ResponsiveContainer>
                </div>

                {chartType === "area" && (
                  <div className="mt-3 flex justify-end gap-4 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-0.5 w-5 bg-[#ff511a]" /> Thực nhận
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-5 border-t-2 border-dashed border-[#0f2342]" />
                      Gross
                    </span>
                  </div>
                )}
              </>
            )}
          </Card>

          {/* ── Lịch sử kỳ lương ── */}
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-4 sm:px-6">
              <div>
                <h3 className="m-0 text-base font-bold text-slate-900 sm:text-lg">
                  Lịch sử kỳ lương
                </h3>
                <p className="m-0 text-xs text-slate-500">
                  Chạm vào một kỳ để xem phiếu lương chi tiết
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                {data.length} kỳ
              </span>
            </div>

            {data.length === 0 ? (
              <div className="m-4 flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-200 py-12 text-slate-400">
                <Wallet size={32} />
                <span className="text-sm">
                  Không có dữ liệu lương năm {selectedYear}
                </span>
              </div>
            ) : (
              <>
                {/* Desktop / tablet */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-slate-50 text-xs text-slate-500">
                        <th className="px-6 py-3 text-left font-semibold">
                          Kỳ lương
                        </th>
                        <th className="px-4 py-3 text-left font-semibold">
                          Loại
                        </th>
                        <th className="px-4 py-3 text-right font-semibold">
                          Ngày công
                        </th>
                        <th className="px-4 py-3 text-right font-semibold">
                          Gross
                        </th>
                        <th className="px-4 py-3 text-right font-semibold">
                          Khấu trừ
                        </th>
                        <th className="hidden px-4 py-3 text-right font-semibold xl:table-cell">
                          Nhận lần 1
                        </th>
                        <th className="hidden px-4 py-3 text-right font-semibold xl:table-cell">
                          Còn lại
                        </th>
                        <th className="px-4 py-3 text-right font-semibold text-[#ff511a]">
                          Thực nhận
                        </th>
                        <th className="w-10 px-4 py-3" />
                      </tr>
                    </thead>
                    <tbody>
                      {data.map((item) => (
                        <tr
                          key={`${item.month}-${item.type}`}
                          onClick={() => setSelectedSalary(item)}
                          className="cursor-pointer border-t border-slate-100 transition-colors hover:bg-orange-50/40"
                        >
                          <td className="px-6 py-3.5 font-semibold text-slate-800">
                            Tháng {item.month}/{item.year}
                          </td>
                          <td className="px-4 py-3.5">
                            <TypeTag type={item.type} />
                          </td>
                          <td className="px-4 py-3.5 text-right tabular-nums text-slate-500">
                            {item.workingDays ?? 0}
                          </td>
                          <td className="px-4 py-3.5 text-right tabular-nums text-slate-600">
                            {money(item.totalGross)}
                          </td>
                          <td className="px-4 py-3.5 text-right tabular-nums text-rose-500">
                            −{money(item.totalDeductions)}
                          </td>
                          <td className="hidden px-4 py-3.5 text-right tabular-nums text-slate-400 xl:table-cell">
                            {money(item.firstReceived)}
                          </td>
                          <td className="hidden px-4 py-3.5 text-right tabular-nums text-slate-400 xl:table-cell">
                            {money(item.actualReceived)}
                          </td>
                          <td className="px-4 py-3.5 text-right font-bold tabular-nums text-[#ff511a]">
                            {money(item.totalMonthlyNet)}
                          </td>
                          <td className="px-4 py-3.5 text-slate-300">
                            <ChevronRight size={16} />
                          </td>
                        </tr>
                      ))}
                      <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold">
                        <td className="px-6 py-3 text-slate-700" colSpan={3}>
                          Tổng {data.length} kỳ
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                          {money(stats.gross)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-rose-500">
                          −{money(stats.deductions)}
                        </td>
                        <td className="hidden px-4 py-3 text-right tabular-nums text-slate-500 xl:table-cell">
                          {money(
                            data.reduce(
                              (s, d) => s + val(d, "firstReceived"),
                              0,
                            ),
                          )}
                        </td>
                        <td className="hidden px-4 py-3 text-right tabular-nums text-slate-500 xl:table-cell">
                          {money(
                            data.reduce(
                              (s, d) => s + val(d, "actualReceived"),
                              0,
                            ),
                          )}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-[#ff511a]">
                          {money(stats.total)}
                        </td>
                        <td />
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Mobile */}
                <div className="divide-y divide-slate-100 md:hidden">
                  {data.map((item) => (
                    <button
                      key={`${item.month}-${item.type}`}
                      onClick={() => setSelectedSalary(item)}
                      className="flex w-full items-center gap-3 p-4 text-left transition active:bg-slate-50"
                    >
                      <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-orange-50 text-[#ff511a]">
                        <span className="text-[10px] font-semibold leading-none">
                          Tháng
                        </span>
                        <span className="text-base font-bold leading-tight">
                          {item.month}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-slate-900">
                            {money(item.totalMonthlyNet)}
                          </span>
                          <TypeTag type={item.type} />
                        </div>
                        <p className="m-0 mt-0.5 truncate text-xs text-slate-500">
                          Gross {money(item.totalGross)} · Trừ{" "}
                          {money(item.totalDeductions)}
                        </p>
                      </div>
                      <ChevronRight
                        size={16}
                        className="shrink-0 text-slate-300"
                      />
                    </button>
                  ))}
                  <div className="flex items-center justify-between bg-slate-50 px-4 py-3 text-sm font-semibold">
                    <span className="text-slate-600">
                      Tổng {data.length} kỳ
                    </span>
                    <span className="text-[#ff511a]">{money(stats.total)}</span>
                  </div>
                </div>
              </>
            )}
          </Card>
        </div>
      )}

      <AnimatePresence>
        {selectedSalary && (
          <SalaryDetailDrawer
            salary={selectedSalary}
            onClose={closeDrawer}
            money={money}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

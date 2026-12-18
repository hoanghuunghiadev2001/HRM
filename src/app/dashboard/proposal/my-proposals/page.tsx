/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  App,
  Button,
  DatePicker,
  Dropdown,
  Empty,
  Input,
  Modal,
  Pagination,
  Progress,
  Select,
  Table,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import dayjs, { Dayjs } from "dayjs";
import {
  CheckCircle2,
  ClipboardList,
  Eye,
  FilePlus2,
  Inbox,
  Layers,
  MoreHorizontal,
  Paperclip,
  RotateCw,
  Search,
  SlidersHorizontal,
  Trash2,
  UserRound,
  XCircle,
} from "lucide-react";
import { useAppSelector } from "@/store/hook";

type Tab = "todo" | "mine" | "involved" | "all";

interface Row {
  id: number;
  name: string;
  title: string;
  description?: string | null;
  status: string;
  proposalType: string;
  testDrive: boolean;
  createdAt: string;
  vehicleAmount: number | null;
  paidAt: string | null;
  fileCount: number;
  proposer: { id: number; name: string; employeeCode: string; brand: string | null; department: string | null };
  createdBy: { id: number; name: string } | null;
  progress: { done: number; total: number };
  waiting: { step: "sign" | "approve"; names: string[] } | null;
  myAction: "sign" | "approve" | null;
  isMine: boolean;
}

interface ListResult {
  total: number;
  data: Row[];
  counts: { todo: number; mine: number | null; involved: number | null; all: number | null };
  canViewAll: boolean;
  scopeBrand: string | null;
}

const STATUS: Record<string, { label: string; pill: string; dot: string }> = {
  pending_signatures: { label: "Đang chờ ký", pill: "bg-amber-50 text-amber-700", dot: "bg-amber-500" },
  waiting_approval: { label: "Đang chờ duyệt", pill: "bg-blue-50 text-blue-700", dot: "bg-blue-500" },
  approved: { label: "Đã duyệt", pill: "bg-green-50 text-green-700", dot: "bg-green-500" },
  rejected: { label: "Đã từ chối", pill: "bg-red-50 text-red-600", dot: "bg-red-500" },
  cancelled: { label: "Đã rút", pill: "bg-slate-100 text-slate-600", dot: "bg-slate-400" },
};

const TYPE_LABEL: Record<string, string> = {
  REGULAR: "Đề xuất chung",
  VEHICLE: "Xe nội bộ",
  VEHICLE_GRAB: "Đặt xe GSM",
};

const TAB_META: Record<Tab, { label: string; hint: string; icon: React.ReactNode }> = {
  todo: { label: "Cần tôi xử lý", hint: "Đề xuất đang tới lượt bạn ký / duyệt", icon: <Inbox size={15} /> },
  mine: { label: "Tôi tạo", hint: "Đề xuất bạn đứng tên hoặc tạo hộ", icon: <UserRound size={15} /> },
  involved: { label: "Tôi ký / duyệt", hint: "Đề xuất có bạn trong danh sách ký / duyệt", icon: <ClipboardList size={15} /> },
  all: { label: "Tất cả đề xuất", hint: "Theo quyền xem tất cả được Admin cấp", icon: <Layers size={15} /> },
};

const fmtMoney = (v: number | null) =>
  v ? new Intl.NumberFormat("vi-VN").format(v) + " đ" : null;

const StatusCell = ({ r }: { r: Row }) => {
  const m = STATUS[r.status] ?? { label: r.status, pill: "bg-slate-100 text-slate-600", dot: "bg-slate-400" };
  return (
    <div className="leading-tight">
      <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${m.pill}`}>
        <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />
        {m.label}
      </span>
      {r.waiting && (
        <div className="mt-1 text-xs text-slate-500">
          {r.waiting.step === "sign" ? "Chờ ký: " : "Chờ duyệt: "}
          <b className="font-semibold text-slate-700">{r.waiting.names.join(", ")}</b>
        </div>
      )}
      {r.status === "approved" && r.paidAt && (
        <div className="mt-1 text-xs font-semibold text-orange-600">Đã thanh toán</div>
      )}
    </div>
  );
};

const TypeTag = ({ r }: { r: Row }) =>
  r.testDrive ? (
    <span className="rounded-md bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700">Xe lái thử</span>
  ) : (
    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
      {TYPE_LABEL[r.proposalType] ?? r.proposalType}
    </span>
  );

export default function ProposalManagementPage() {
  const router = useRouter();
  const { message } = App.useApp();
  const { role } = useAppSelector((s) => s.user);
  const isAdmin = role === "ADMIN";

  const [tab, setTab] = useState<Tab>("todo");
  const [result, setResult] = useState<ListResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<string>();
  const [ptype, setPtype] = useState<string>();
  const [range, setRange] = useState<[Dayjs, Dayjs] | null>(null);
  const [dept, setDept] = useState<number>();
  const [brand, setBrand] = useState<string>();
  const [departments, setDepartments] = useState<{ id: number; name: string }[]>([]);
  const [showFilters, setShowFilters] = useState(false);
  const [act, setAct] = useState<{ row: Row; decision: "approved" | "rejected" } | null>(null);
  const [reason, setReason] = useState("");
  const [acting, setActing] = useState(false);
  const firstLoad = useRef(true);
  const hadTabParam = useRef(false);
  const [restored, setRestored] = useState(false);
  const pendingPage = useRef<number | null>(null);

  // Khôi phục tab + bộ lọc + trang từ địa chỉ trang để bấm "Quay lại" vẫn giữ nguyên
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const t = q.get("tab") as Tab | null;
    if (t && t in TAB_META) {
      hadTabParam.current = true;
      setTab(t);
    }
    if (q.get("search")) setSearch(q.get("search")!);
    if (q.get("status")) setStatus(q.get("status")!);
    if (q.get("type")) setPtype(q.get("type")!);
    const from = q.get("from"), to = q.get("to");
    if (from && to && dayjs(from).isValid() && dayjs(to).isValid()) setRange([dayjs(from), dayjs(to)]);
    const d = Number(q.get("dept"));
    if (d > 0) setDept(d);
    if (q.get("brand")) setBrand(q.get("brand")!);
    const ps = Number(q.get("pageSize"));
    if ([10, 20, 50].includes(ps)) setPageSize(ps);
    const p = Number(q.get("page"));
    if (p > 1) pendingPage.current = p;
    if (q.get("status") || q.get("type") || from || q.get("dept") || q.get("brand")) setShowFilters(true);
    setRestored(true);
  }, []);

  // Ghi trạng thái lọc hiện tại lên địa chỉ trang (không tạo thêm lịch sử)
  useEffect(() => {
    if (!restored) return;
    const u = new URL(window.location.href);
    const set = (k: string, v?: string | number | null) =>
      v !== undefined && v !== null && v !== "" ? u.searchParams.set(k, String(v)) : u.searchParams.delete(k);
    set("tab", hadTabParam.current || tab !== "todo" ? tab : null);
    set("search", search.trim() || null);
    set("status", status);
    set("type", ptype);
    set("from", range ? range[0].format("YYYY-MM-DD") : null);
    set("to", range ? range[1].format("YYYY-MM-DD") : null);
    set("dept", tab === "all" ? dept : null);
    set("brand", tab === "all" ? brand : null);
    set("page", page > 1 ? page : null);
    set("pageSize", pageSize !== 10 ? pageSize : null);
    if (u.href !== window.location.href) window.history.replaceState(window.history.state, "", u);
  }, [restored, tab, search, status, ptype, range, dept, brand, page, pageSize]);

  useEffect(() => {
    fetch("/api/departments")
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => setDepartments(Array.isArray(d) ? d : []))
      .catch(() => {});
  }, []);

  const load = useCallback(
    async (opts?: { tab?: Tab; page?: number }) => {
      const t = opts?.tab ?? tab;
      const p = opts?.page ?? page;
      setLoading(true);
      try {
        const qs = new URLSearchParams({ tab: t, page: String(p), pageSize: String(pageSize) });
        if (search.trim()) qs.set("search", search.trim());
        if (status) qs.set("status", status);
        if (ptype) qs.set("proposalType", ptype);
        if (range) {
          qs.set("createdFrom", range[0].format("YYYY-MM-DD"));
          qs.set("createdTo", range[1].format("YYYY-MM-DD"));
        }
        if (t === "all" && dept) qs.set("departmentId", String(dept));
        if (t === "all" && brand) qs.set("brand", brand);
        const r = await fetch(`/api/proposals/my-proposals?${qs}`, { cache: "no-store" });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        setResult(j);
        // Lần đầu: không có việc cần xử lý → chuyển sang "Tôi tạo"
        if (firstLoad.current) {
          firstLoad.current = false;
          if (t === "todo" && j.counts.todo === 0 && !hadTabParam.current) {
            setTab("mine");
            return;
          }
        }
      } catch (e: any) {
        message.error(e.message || "Không tải được danh sách đề xuất");
      } finally {
        setLoading(false);
      }
    },
    [tab, page, pageSize, search, status, ptype, range, dept, brand, message],
  );

  // Đổi bộ lọc → về trang 1 (ô tìm kiếm chờ 400ms)
  useEffect(() => {
    // Chờ khôi phục bộ lọc từ URL xong mới tải, tránh gọi API thừa
    if (!restored) return;
    const h = setTimeout(() => {
      // Lần đầu quay lại: giữ trang đang xem (?page=), các lần sau về trang 1
      const p = pendingPage.current ?? 1;
      pendingPage.current = null;
      setPage(p);
      load({ page: p });
    }, 400);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restored, tab, pageSize, search, status, ptype, range, dept, brand]);

  const switchTab = (t: Tab) => {
    hadTabParam.current = true;
    setTab(t);
  };

  const onPage = (p: number, ps?: number) => {
    if (ps && ps !== pageSize) return setPageSize(ps);
    setPage(p);
    load({ page: p });
  };

  const openDetail = (id: number) => router.push(`/dashboard/proposal/my-proposals/${id}`);

  const decide = async () => {
    if (!act) return;
    if (act.decision === "rejected" && !reason.trim()) return message.error("Vui lòng nhập lý do từ chối");
    setActing(true);
    try {
      const r = await fetch(`/api/proposals/${act.row.id}/${act.row.myAction}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: act.decision, reason: reason.trim() || undefined }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Thao tác thất bại");
      message.success(act.decision === "approved" ? "Đã đồng ý" : "Đã từ chối");
      setAct(null);
      setReason("");
      load();
    } catch (e: any) {
      message.error(e.message);
    } finally {
      setActing(false);
    }
  };

  const remove = (r: Row) =>
    Modal.confirm({
      title: `Xóa đề xuất #${r.id}?`,
      content: `"${r.name}" sẽ bị xóa vĩnh viễn, không khôi phục được. Nếu chỉ muốn hủy, hãy dùng "Rút đề xuất" trong trang chi tiết.`,
      okText: "Xóa vĩnh viễn",
      okButtonProps: { danger: true },
      cancelText: "Không",
      onOk: async () => {
        const res = await fetch(`/api/proposals/${r.id}`, { method: "DELETE" });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) return message.error(j.error || "Xóa thất bại");
        message.success(j.message || "Đã xóa đề xuất");
        load();
      },
    });

  const counts = result?.counts;
  const tabs: Tab[] = ["todo", "mine", "involved", ...(result?.canViewAll ? (["all"] as Tab[]) : [])];
  const activeFilters = [status, ptype, range, tab === "all" ? dept : null, tab === "all" ? brand : null].filter(Boolean).length;

  const actionButtons = (r: Row, block = false) => (
    <div className={`flex items-center gap-1.5 ${block ? "w-full" : "justify-end"}`} onClick={(e) => e.stopPropagation()}>
      {r.myAction && (
        <>
          <Button
            type="primary"
            size={block ? "middle" : "small"}
            icon={<CheckCircle2 size={14} />}
            className={block ? "flex-1" : ""}
            onClick={() => setAct({ row: r, decision: "approved" })}
          >
            {r.myAction === "sign" ? "Đồng ý" : "Duyệt"}
          </Button>
          <Button
            danger
            size={block ? "middle" : "small"}
            icon={<XCircle size={14} />}
            className={block ? "flex-1" : ""}
            onClick={() => setAct({ row: r, decision: "rejected" })}
          >
            Từ chối
          </Button>
        </>
      )}
      <Button size={block ? "middle" : "small"} icon={<Eye size={14} />} onClick={() => openDetail(r.id)} className={block ? "flex-1" : ""}>
        Xem
      </Button>
      {isAdmin && (
        <Dropdown
          trigger={["click"]}
          menu={{
            items: [{ key: "del", danger: true, icon: <Trash2 size={14} />, label: "Xóa đề xuất", onClick: () => remove(r) }],
          }}
        >
          <Button size={block ? "middle" : "small"} type="text" icon={<MoreHorizontal size={16} />} />
        </Dropdown>
      )}
    </div>
  );

  const columns: ColumnsType<Row> = [
    {
      title: "Đề xuất",
      key: "name",
      render: (_, r) => (
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-400">#{r.id}</span>
            <TypeTag r={r} />
            {r.myAction && (
              <span className="rounded-md bg-[#ff511a] px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                Tới lượt bạn
              </span>
            )}
          </div>
          <Link
            href={`/dashboard/proposal/my-proposals/${r.id}`}
            className="mt-0.5 block font-semibold text-slate-900 hover:text-[#ff511a]"
            onClick={(e) => e.stopPropagation()}
          >
            {r.name}
          </Link>
          {r.description && <div className="line-clamp-1 text-xs text-slate-500">{r.description}</div>}
          <div className="mt-0.5 flex flex-wrap gap-x-3 text-[11px] text-slate-400">
            {r.fileCount > 0 && (
              <span className="inline-flex items-center gap-1">
                <Paperclip size={11} /> {r.fileCount} file
              </span>
            )}
            {fmtMoney(r.vehicleAmount) && <span>{fmtMoney(r.vehicleAmount)}</span>}
          </div>
        </div>
      ),
    },
    {
      title: "Người đề xuất",
      key: "proposer",
      width: 200,
      render: (_, r) => (
        <div className="leading-tight">
          <div className="text-sm font-medium text-slate-800">{r.proposer.name}</div>
          <div className="text-xs text-slate-400">
            {r.proposer.employeeCode}
            {r.proposer.department ? ` · ${r.proposer.department}` : ""}
          </div>
          {r.createdBy && r.createdBy.id !== r.proposer.id && (
            <div className="text-[11px] text-slate-400">Tạo hộ: {r.createdBy.name}</div>
          )}
        </div>
      ),
    },
    { title: "Trạng thái", key: "status", width: 210, render: (_, r) => <StatusCell r={r} /> },
    {
      title: "Tiến độ",
      key: "progress",
      width: 110,
      render: (_, r) => (
        <div className="w-20">
          <Progress
            percent={r.progress.total ? Math.round((r.progress.done / r.progress.total) * 100) : 0}
            size="small"
            showInfo={false}
            status={r.status === "rejected" || r.status === "cancelled" ? "exception" : r.status === "approved" ? "success" : "active"}
            strokeColor={r.status === "pending_signatures" || r.status === "waiting_approval" ? "#ff511a" : undefined}
          />
          <div className="text-[11px] text-slate-400">
            {r.progress.done}/{r.progress.total} người
          </div>
        </div>
      ),
    },
    {
      title: "Ngày tạo",
      key: "createdAt",
      width: 120,
      render: (_, r) => (
        <div className="text-xs leading-tight text-slate-600">
          {dayjs(r.createdAt).format("DD/MM/YYYY")}
          <div className="text-slate-400">{dayjs(r.createdAt).format("HH:mm")}</div>
        </div>
      ),
    },
  ];

  const rows = result?.data ?? [];
  // Cột thao tác: rộng khi có nút Đồng ý / Từ chối, hẹp khi chỉ có "Xem"
  columns.push({
    title: "",
    key: "actions",
    width: rows.some((r) => r.myAction) ? 250 : isAdmin ? 120 : 90,
    fixed: "right",
    render: (_, r) => actionButtons(r),
  });

  return (
    <div className="mx-auto w-full max-w-[1500px]">
      {/* Header */}
      <div className="mb-4 flex flex-col gap-3 sm:mb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0f2342] to-[#16325f] text-white shadow-lg shadow-slate-900/20">
            <ClipboardList size={20} />
          </div>
          <div>
            <h2 className="m-0 text-xl font-bold text-slate-900 sm:text-2xl">Quản lý đề xuất</h2>
            <p className="m-0 text-sm text-slate-500">{TAB_META[tab].hint}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button icon={<RotateCw size={15} />} size="large" className="rounded-xl" onClick={() => load()}>
            Làm mới
          </Button>
          <Button
            type="primary"
            size="large"
            icon={<FilePlus2 size={16} />}
            className="flex-1 rounded-xl font-semibold shadow-lg shadow-orange-500/25 sm:flex-none"
            onClick={() => router.push("/dashboard/proposal")}
          >
            Tạo đề xuất mới
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="-mx-3 mb-3 flex gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map((t) => {
          const active = tab === t;
          const n = counts?.[t];
          const alert = t === "todo" && (counts?.todo ?? 0) > 0;
          return (
            <button
              key={t}
              onClick={() => switchTab(t)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition ${
                active ? "bg-slate-900 text-white shadow-md" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
              }`}
            >
              {TAB_META[t].icon}
              {TAB_META[t].label}
              {n !== null && n !== undefined && (
                <span
                  className={`min-w-5 rounded-full px-1.5 text-center text-xs font-bold ${
                    alert ? "bg-[#ff511a] text-white" : active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {n.toLocaleString("vi-VN")}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Bộ lọc */}
      <div className="mb-4 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-200/70">
        <div className="flex items-center gap-2">
          <Input
            allowClear
            size="large"
            prefix={<Search size={15} className="text-slate-400" />}
            placeholder="Tìm tên đề xuất, mã #, người đề xuất hoặc MSNV"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Button
            size="large"
            icon={<SlidersHorizontal size={15} />}
            onClick={() => setShowFilters((s) => !s)}
            className="relative shrink-0 rounded-xl lg:hidden"
          >
            Lọc
            {activeFilters > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#ff511a] px-1 text-[10px] font-bold text-white">
                {activeFilters}
              </span>
            )}
          </Button>
        </div>
        <div className={`${showFilters ? "grid" : "hidden"} mt-3 grid-cols-1 gap-2 sm:grid-cols-2 lg:grid lg:grid-cols-5`}>
          <Select
            allowClear
            placeholder="Trạng thái"
            value={status}
            onChange={setStatus}
            options={Object.entries(STATUS).map(([value, m]) => ({ value, label: m.label }))}
          />
          <Select
            allowClear
            placeholder="Loại đề xuất"
            value={ptype}
            onChange={setPtype}
            options={[
              { value: "REGULAR", label: "Đề xuất chung" },
              { value: "VEHICLE", label: "Xe nội bộ" },
              { value: "TEST_DRIVE", label: "Xe lái thử" },
              { value: "VEHICLE_GRAB", label: "Đặt xe GSM" },
            ]}
          />
          <DatePicker.RangePicker
            value={range}
            onChange={(v) => setRange(v?.[0] && v?.[1] ? [v[0], v[1]] : null)}
            format="DD/MM/YYYY"
            placeholder={["Tạo từ ngày", "đến ngày"]}
            presets={[
              { label: "Tháng này", value: [dayjs().startOf("month"), dayjs()] },
              { label: "Tháng trước", value: [dayjs().subtract(1, "month").startOf("month"), dayjs().subtract(1, "month").endOf("month")] },
              { label: "30 ngày", value: [dayjs().subtract(29, "day"), dayjs()] },
            ]}
          />
          {tab === "all" && (
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="Phòng ban người đề xuất"
              value={dept}
              onChange={setDept}
              options={departments.map((d) => ({ value: d.id, label: d.name }))}
            />
          )}
          {tab === "all" && !result?.scopeBrand && (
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
          )}
        </div>
        {tab === "all" && result?.scopeBrand && (
          <div className="mt-2 text-xs text-slate-500">Phạm vi được xem: chi nhánh {result.scopeBrand}</div>
        )}
      </div>

      {/* Danh sách */}
      {rows.length === 0 && !loading ? (
        <div className="rounded-2xl bg-white py-16 shadow-sm ring-1 ring-slate-200/70">
          <Empty
            description={
              tab === "todo"
                ? "Không có đề xuất nào đang chờ bạn ký / duyệt"
                : search || activeFilters
                  ? "Không có đề xuất khớp bộ lọc"
                  : "Chưa có đề xuất nào"
            }
          />
        </div>
      ) : (
        <>
          <div className="proposal-table hidden overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70 md:block">
            <Table<Row>
              columns={columns}
              dataSource={rows}
              rowKey="id"
              loading={loading}
              scroll={{ x: 980 }}
              rowClassName={(r) => (r.myAction ? "row-mine" : "")}
              onRow={(r) => ({ onClick: () => openDetail(r.id), style: { cursor: "pointer" } })}
              pagination={{
                current: page,
                pageSize,
                total: result?.total ?? 0,
                showSizeChanger: true,
                pageSizeOptions: [10, 20, 50],
                showTotal: (t) => `${t.toLocaleString("vi-VN")} đề xuất`,
                onChange: onPage,
              }}
            />
          </div>

          {/* Điện thoại */}
          <div className="space-y-3 md:hidden">
            {rows.map((r) => (
              <div
                key={r.id}
                onClick={() => openDetail(r.id)}
                className={`rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 ${r.myAction ? "border-l-4 border-[#ff511a]" : ""}`}
              >
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-400">#{r.id}</span>
                  <TypeTag r={r} />
                  <span className="ml-auto text-[11px] text-slate-400">{dayjs(r.createdAt).format("HH:mm DD/MM")}</span>
                </div>
                <div className="mt-1 font-semibold text-slate-900">{r.name}</div>
                {r.description && <div className="line-clamp-2 text-xs text-slate-500">{r.description}</div>}
                <div className="mt-2 flex items-end justify-between gap-2">
                  <div className="text-xs text-slate-500">
                    {r.proposer.name}
                    {r.proposer.department ? ` · ${r.proposer.department}` : ""}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {r.progress.done}/{r.progress.total} người
                  </div>
                </div>
                <div className="mt-2">
                  <StatusCell r={r} />
                </div>
                <div className="mt-3">{actionButtons(r, true)}</div>
              </div>
            ))}
            <div className="flex justify-center pt-1">
              <Pagination size="small" current={page} pageSize={pageSize} total={result?.total ?? 0} onChange={onPage} />
            </div>
          </div>
        </>
      )}

      {/* Xác nhận đồng ý / từ chối ngay trên danh sách */}
      <Modal
        open={!!act}
        title={
          act?.decision === "approved"
            ? `${act.row.myAction === "sign" ? "Đồng ý" : "Duyệt"} đề xuất #${act.row.id}?`
            : `Từ chối đề xuất #${act?.row.id}?`
        }
        okText={act?.decision === "approved" ? (act.row.myAction === "sign" ? "Đồng ý" : "Duyệt") : "Từ chối"}
        okButtonProps={{ danger: act?.decision === "rejected", loading: acting }}
        cancelText="Hủy"
        onOk={decide}
        onCancel={() => {
          setAct(null);
          setReason("");
        }}
        centered
      >
        {act && (
          <div className="space-y-3">
            <div className="rounded-xl bg-slate-50 px-3 py-2 text-sm">
              <div className="font-semibold text-slate-900">{act.row.name}</div>
              <div className="text-xs text-slate-500">
                {act.row.proposer.name} · {dayjs(act.row.createdAt).format("HH:mm DD/MM/YYYY")}
              </div>
            </div>
            <Input.TextArea
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={act.decision === "rejected" ? "Lý do từ chối (bắt buộc)" : "Ghi chú (không bắt buộc)"}
            />
            <div className="text-xs text-slate-500">
              Nên mở <b>Xem</b> để đọc file đính kèm trước khi quyết định.
            </div>
          </div>
        )}
      </Modal>

      <style jsx global>{`
        .proposal-table .ant-table-thead > tr > th {
          background: #f8fafc;
          font-weight: 600;
          color: #475569;
        }
        .proposal-table .row-mine > td {
          background: #fff7ed !important;
        }
        .proposal-table .ant-table-tbody > tr:hover > td {
          background: #fff1e6 !important;
        }
      `}</style>
    </div>
  );
}

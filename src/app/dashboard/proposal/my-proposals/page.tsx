/* eslint-disable @typescript-eslint/no-unused-vars */
"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useEffect, useState, useMemo } from "react";
import {
  Table,
  Button,
  message,
  Input,
  Select,
  DatePicker,
  TreeSelect,
  Pagination,
  Empty,
} from "antd";
import {
  FileTextOutlined,
  EyeOutlined,
  CheckCircleOutlined,
  CloseOutlined,
  ClockCircleOutlined,
  ReloadOutlined,
  PlusOutlined,
  FilterOutlined,
  DeleteOutlined,
} from "@ant-design/icons";
import type { ColumnsType } from "antd/es/table";
import { useRouter } from "next/navigation";
import axios from "axios";
import dayjs, { Dayjs } from "dayjs";

import ModalLoading from "@/components/modalLoading";
import { useAppSelector } from "@/store/hook";
import { Department } from "@/lib/interface";

const { Search } = Input;

interface Proposal {
  id: number;
  name: string;
  title: string;
  description?: string;
  status: string;
  proposalType?: string;
  testDrive?: boolean;
  createdAt: string;
  proposer: { id: number; name: string; employeeCode: string };
  file?: { id: number; filename: string };
  signers: Array<{ signer: { id: number; name: string }; status: string }>;
  approvers: Array<{ approver: { id: number; name: string }; status: string }>;
}

interface resultData {
  data: Proposal[];
  total: number;
}

type TabKey = "created" | "sign" | "approve";

const STATUS_META: Record<
  string,
  { label: string; pill: string; dot: string }
> = {
  pending_signatures: {
    label: "Đang chờ ký",
    pill: "bg-amber-50 text-amber-700",
    dot: "bg-amber-500",
  },
  waiting_approval: {
    label: "Đang chờ duyệt",
    pill: "bg-blue-50 text-blue-700",
    dot: "bg-blue-500",
  },
  approved: {
    label: "Đã duyệt",
    pill: "bg-green-50 text-green-700",
    dot: "bg-green-500",
  },
  rejected: {
    label: "Đã từ chối",
    pill: "bg-red-50 text-red-600",
    dot: "bg-red-500",
  },
  cancelled: {
    label: "Đã rút",
    pill: "bg-slate-100 text-slate-600",
    dot: "bg-slate-400",
  },
};

const TYPE_LABEL: Record<string, string> = {
  REGULAR: "Đề xuất chung",
  VEHICLE: "Đề xuất xe",
  VEHICLE_GRAB: "Đặt xe GSM",
};

const StatusPill = ({ status }: { status: string }) => {
  const m = STATUS_META[status] ?? {
    label: status,
    pill: "bg-slate-100 text-slate-600",
    dot: "bg-slate-400",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${m.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />
      {m.label}
    </span>
  );
};

export default function MyProposalsPolished() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [createdProposals, setCreatedProposals] = useState<resultData>({
    data: [],
    total: 0,
  });
  const [pendingSignatures, setPendingSignatures] = useState<resultData>({
    data: [],
    total: 0,
  });
  const [pendingApprovals, setPendingApprovals] = useState<resultData>({
    data: [],
    total: 0,
  });
  const [filterDepartment, setDepartment] = useState<string>();

  const [departments, setDepartments] = useState<Department[]>([]);
  const [actionLoading, setActionLoading] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState<string | undefined>();
  const [proposalTypeFilter, setProposalTypeFilter] = useState<
    string | undefined
  >();
  const [selectedDate, setSelectedDate] = useState<Dayjs | null>(null);
  const [tab, setTab] = useState<TabKey>("created");
  const [showFilters, setShowFilters] = useState(false);

  const { employeeCode, role } = useAppSelector((state) => state.user);
  const [msg, contextHolder] = message.useMessage();

  const listDepartment = async () => {
    const res = await fetch("/api/departments");
    if (!res.ok) throw new Error("Lấy dữ liệu thất bại");
    const departmentsData = await res.json();
    setDepartments(departmentsData);
  };

  const fetchProposals = async (p = page, ps = pageSize) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(p),
        pageSize: String(ps),
        search: searchText || "",
      });
      if (statusFilter) params.append("status", statusFilter);
      if (proposalTypeFilter) params.append("proposalType", proposalTypeFilter);

      if (filterDepartment) params.append("departmentId", filterDepartment);
      if (selectedDate) {
        const d = selectedDate.format("YYYY-MM-DD");
        params.append("createdFrom", d);
        params.append("createdTo", d);
      }

      const response = await fetch(
        `/api/proposals/my-proposals?${params.toString()}`,
      );
      const data = await response.json();

      if (response.ok) {
        setCreatedProposals(data.created || { data: [], total: 0 });
        setPendingApprovals(data.need_to_approve || { data: [], total: 0 });
        setPendingSignatures(data.need_to_sign || { data: [], total: 0 });
      } else {
        msg.error(data.error || "Không thể tải danh sách đề xuất");
      }
    } catch (error) {
      console.error("Fetch error:", error);
      msg.error("Không thể kết nối đến server");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      fetchProposals(1, pageSize);
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, proposalTypeFilter, selectedDate, pageSize]);

  useEffect(() => {
    fetchProposals(); /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [page, filterDepartment]);

  const showConfirm = async (
    proposalId: number,
    action: "sign" | "approve",
    status: "approved" | "rejected",
  ) => {
    setActionLoading(proposalId);
    try {
      await axios.post(`/api/proposals/${proposalId}/${action}`, {
        proposalId,
        status,
      });
      msg.success(status === "approved" ? "Hoàn tất thành công" : "Đã từ chối");
      fetchProposals();
    } catch (error) {
      console.error("Approval error:", error);
      msg.error("Có lỗi xảy ra khi gửi phê duyệt.");
    } finally {
      setActionLoading(null);
    }
  };

  const handleViewDetail = (proposalId: number) => {
    const url = `/dashboard/proposal/my-proposals/${proposalId}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const treeData = departments.map((dept) => ({
    value: dept.id.toString(),
    title: dept.name.toString(),
    key: dept.id,
    children: dept.positions.map((pos: any) => ({
      value: `${dept.id}-${pos.id}`,
      title: ` ${pos.name}`,
      key: `${dept.id}-${pos.id}`,
    })),
  }));

  const handleDeleteProposal = async (proposalId: number) => {
    if (!confirm("Bạn có chắc muốn xóa đề xuất này?")) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/proposals/${proposalId}`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = await res.json();
      if (res.ok) {
        msg.success(data.message || "Xóa đề xuất thành công");
        fetchProposals(page, pageSize);
      } else {
        msg.error(data.error || "Xóa thất bại");
      }
    } catch (err) {
      console.error(err);
      msg.error("Có lỗi xảy ra khi xóa đề xuất");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    listDepartment();
  }, []);

  /* ---------- Cấu hình tab ---------- */
  const tabs: {
    key: TabKey;
    label: string;
    icon: React.ReactNode;
    result: resultData;
    action: "sign" | "approve" | null;
    alert: boolean;
  }[] = [
    {
      key: "created",
      label: "Đề xuất của tôi",
      icon: <FileTextOutlined />,
      result: createdProposals,
      action: null,
      alert: false,
    },
    {
      key: "sign",
      label: "Cần ký",
      icon: <ClockCircleOutlined />,
      result: pendingSignatures,
      action: "sign",
      alert: pendingSignatures.total > 0,
    },
    {
      key: "approve",
      label: "Cần phê duyệt",
      icon: <CheckCircleOutlined />,
      result: pendingApprovals,
      action: "approve",
      alert: pendingApprovals.total > 0,
    },
  ];
  const activeTab = tabs.find((t) => t.key === tab)!;

  const activeFilterCount = [
    filterDepartment,
    statusFilter,
    proposalTypeFilter,
    selectedDate,
  ].filter(Boolean).length;

  const onPageChange = (p: number, ps?: number) => {
    setPage(p);
    setPageSize(ps || pageSize);
  };

  /* ---------- Hành động theo hàng ---------- */
  const renderActions = (
    record: Proposal,
    action: "sign" | "approve" | null,
    block = false,
  ) => {
    const base = block ? "flex-1" : "";
    if (action === null) {
      return (
        <div className={`flex items-center gap-2 ${block ? "w-full" : ""}`}>
          <Button
            icon={<EyeOutlined />}
            size={block ? "middle" : "small"}
            className={base}
            onClick={(e) => {
              e.stopPropagation();
              handleViewDetail(record.id);
            }}
          >
            Xem
          </Button>
          {role === "ADMIN" && (
            <Button
              danger
              icon={<DeleteOutlined />}
              size={block ? "middle" : "small"}
              className={base}
              onClick={(e) => {
                e.stopPropagation();
                handleDeleteProposal(record.id);
              }}
            >
              Xóa
            </Button>
          )}
        </div>
      );
    }
    return (
      <div
        className={`flex items-center gap-2 ${block ? "w-full flex-wrap" : ""}`}
      >
        <Button
          type="primary"
          icon={<CheckCircleOutlined />}
          size={block ? "middle" : "small"}
          className={`${base} ${block ? "min-w-[120px]" : ""}`}
          loading={actionLoading === record.id}
          onClick={(e) => {
            e.stopPropagation();
            showConfirm(record.id, action, "approved");
          }}
        >
          {action === "sign" ? "Đồng ý" : "Phê duyệt"}
        </Button>
        <Button
          danger
          icon={<CloseOutlined />}
          size={block ? "middle" : "small"}
          className={base}
          loading={actionLoading === record.id}
          onClick={(e) => {
            e.stopPropagation();
            showConfirm(record.id, action, "rejected");
          }}
        >
          Từ chối
        </Button>
        <Button
          type="text"
          icon={<EyeOutlined />}
          size={block ? "middle" : "small"}
          onClick={(e) => {
            e.stopPropagation();
            handleViewDetail(record.id);
          }}
        >
          Xem
        </Button>
      </div>
    );
  };

  /* ---------- Cột bảng (desktop) ---------- */
  const columnsFor = (
    action: "sign" | "approve" | null,
  ): ColumnsType<Proposal> => [
    {
      title: "Tên đề xuất",
      dataIndex: "name",
      key: "name",
      width: 260,
      render: (text, record) => (
        <div>
          <div className="font-semibold text-slate-900">{text}</div>
          {record.description && (
            <div className="mt-0.5 line-clamp-2 text-xs text-slate-500">
              {record.description}
            </div>
          )}
        </div>
      ),
    },
    {
      title: "Người lập",
      key: "proposer",
      width: 180,
      render: (_, r) => (
        <div className="leading-tight">
          <div className="text-sm font-medium text-slate-800">
            {r.proposer?.name}
          </div>
          <div className="text-xs text-slate-400">
            {r.proposer?.employeeCode}
          </div>
        </div>
      ),
    },
    {
      title: "Trạng thái",
      dataIndex: "status",
      key: "status",
      width: 140,
      render: (status) => <StatusPill status={status} />,
    },
    {
      title: "Loại",
      dataIndex: "proposalType",
      key: "proposalType",
      width: 130,
      render: (t, r) =>
        r.testDrive ? (
          <span className="rounded-md bg-violet-50 px-2 py-0.5 text-xs font-semibold text-violet-700">
            Xe lái thử
          </span>
        ) : (
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
            {TYPE_LABEL[t] ?? "Đề xuất xe"}
          </span>
        ),
    },
    {
      title: "Ngày tạo",
      dataIndex: "createdAt",
      key: "createdAt",
      width: 140,
      render: (d) => (
        <span className="text-xs text-slate-600">
          {dayjs(d).format("HH:mm DD/MM/YYYY")}
        </span>
      ),
    },
    {
      title: "Thao tác",
      key: "actions",
      width: action ? 290 : 160,
      fixed: "right",
      render: (_: any, record: Proposal) => renderActions(record, action),
    },
  ];

  const rowClassName = (record: Proposal) => {
    if (record.status === "pending_signatures") return "row-highlight-pending";
    if (record.status === "waiting_approval") return "row-highlight-approve";
    return "";
  };

  return (
    <div className="mx-auto w-full max-w-[1500px]">
      {contextHolder}
      <ModalLoading isOpen={loading} />

      {/* ============ Header ============ */}
      <div className="mb-4 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0f2342] to-[#16325f] text-lg text-white shadow-lg shadow-slate-900/20">
            <FileTextOutlined />
          </div>
          <div>
            <h2 className="m-0 text-xl font-bold text-slate-900 sm:text-2xl">
              Quản lý đề xuất
            </h2>
            <p className="m-0 text-sm text-slate-500">
              Theo dõi đề xuất của bạn, ưu tiên những việc cần hành động
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            icon={<ReloadOutlined />}
            size="large"
            className="flex-1 rounded-xl sm:flex-none"
            onClick={() => fetchProposals(1, pageSize)}
          >
            Làm mới
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            size="large"
            className="flex-[2] rounded-xl font-semibold shadow-lg shadow-orange-500/25 sm:flex-none"
            onClick={() => router.push("/dashboard/proposal")}
          >
            Tạo đề xuất mới
          </Button>
        </div>
      </div>

      {/* ============ Bộ lọc ============ */}
      <div className="mb-4 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-200/70 sm:p-4">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Search
              placeholder="Tìm theo tên đề xuất..."
              allowClear
              size="large"
              onChange={(e) => setSearchText(e.target.value)}
              value={searchText}
              onPressEnter={() => fetchProposals(1, pageSize)}
              onSearch={() => fetchProposals(1, pageSize)}
            />
          </div>
          <Button
            size="large"
            icon={<FilterOutlined />}
            onClick={() => setShowFilters((s) => !s)}
            className="relative shrink-0 rounded-xl md:hidden"
          >
            Lọc
            {activeFilterCount > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#ff511a] px-1 text-[10px] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
          </Button>
        </div>

        <div
          className={`${
            showFilters ? "grid" : "hidden"
          } mt-3 grid-cols-1 gap-3 min-[480px]:grid-cols-2 md:grid md:grid-cols-4`}
        >
          <TreeSelect
            showSearch
            size="large"
            style={{ width: "100%" }}
            value={filterDepartment}
            styles={{ popup: { root: { maxHeight: 400, overflow: "auto" } } }}
            placeholder="Phòng ban"
            allowClear
            onChange={(v: string) => setDepartment(v)}
            showCheckedStrategy="SHOW_ALL"
            treeData={treeData}
          />
          <Select
            size="large"
            placeholder="Trạng thái"
            allowClear
            style={{ width: "100%" }}
            value={statusFilter}
            onChange={(val) => setStatusFilter(val)}
            options={[
              { value: "pending_signatures", label: "Đang chờ ký" },
              { value: "waiting_approval", label: "Đang chờ duyệt" },
              { value: "approved", label: "Đã duyệt" },
              { value: "rejected", label: "Đã từ chối" },
              { value: "cancelled", label: "Đã rút" },
            ]}
          />
          <Select
            size="large"
            placeholder="Loại đề xuất"
            allowClear
            style={{ width: "100%" }}
            value={proposalTypeFilter}
            onChange={(val) => setProposalTypeFilter(val)}
            options={[
              { value: "REGULAR", label: "Đề xuất chung" },
              { value: "VEHICLE", label: "Đề xuất xe" },
              { value: "VEHICLE_GRAB", label: "Đề xuất đặt xe" },
            ]}
          />
          <DatePicker
            size="large"
            value={selectedDate}
            onChange={(d) => setSelectedDate(d)}
            format="DD/MM/YYYY"
            placeholder="Ngày tạo"
            allowClear
            style={{ width: "100%" }}
          />
        </div>
      </div>

      {/* ============ Tab ============ */}
      <div className="-mx-3 mb-4 flex gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition ${
                active
                  ? "bg-slate-900 text-white shadow-md"
                  : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
              }`}
            >
              {t.icon}
              {t.label}
              <span
                className={`min-w-5 rounded-full px-1.5 text-center text-xs font-bold ${
                  active
                    ? "bg-white/20 text-white"
                    : t.alert
                      ? "bg-[#ff511a] text-white"
                      : "bg-slate-100 text-slate-500"
                }`}
              >
                {t.result.total}
              </span>
            </button>
          );
        })}
      </div>

      {/* ============ Nội dung ============ */}
      {activeTab.result.data.length === 0 && !loading ? (
        <div className="rounded-2xl bg-white py-16 shadow-sm ring-1 ring-slate-200/70">
          <Empty description="Không có đề xuất nào" />
        </div>
      ) : (
        <>
          {/* Desktop / tablet: bảng */}
          <div className="proposal-table hidden overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70 md:block">
            <Table
              columns={columnsFor(activeTab.action)}
              dataSource={activeTab.result.data}
              rowKey={(r) => String(r.id)}
              loading={loading}
              scroll={{ x: 1000 }}
              pagination={{
                current: page,
                pageSize,
                total: activeTab.result.total,
                showSizeChanger: true,
                onChange: onPageChange,
              }}
              rowClassName={rowClassName}
            />
          </div>

          {/* Mobile: danh sách thẻ */}
          <div className="space-y-3 md:hidden">
            {activeTab.result.data.map((r) => (
              <div
                key={r.id}
                className={`rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 ${
                  r.status === "pending_signatures"
                    ? "border-l-4 border-amber-400"
                    : r.status === "waiting_approval"
                      ? "border-l-4 border-blue-400"
                      : ""
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900">
                      {r.name}
                    </div>
                    {r.description && (
                      <div className="mt-0.5 line-clamp-2 text-xs text-slate-500">
                        {r.description}
                      </div>
                    )}
                  </div>
                  <StatusPill status={r.status} />
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
                  <span>
                    <span className="text-slate-400">Người lập: </span>
                    <b className="font-semibold text-slate-700">
                      {r.proposer?.name}
                    </b>
                  </span>
                  <span>
                    <span className="text-slate-400">Loại: </span>
                    {r.testDrive
                      ? "Xe lái thử"
                      : (TYPE_LABEL[r.proposalType ?? ""] ?? "Đề xuất xe")}
                  </span>
                  <span className="w-full text-slate-400">
                    {dayjs(r.createdAt).format("HH:mm DD/MM/YYYY")}
                  </span>
                </div>

                <div className="mt-3">
                  {renderActions(r, activeTab.action, true)}
                </div>
              </div>
            ))}

            <div className="flex justify-center pt-2">
              <Pagination
                size="small"
                current={page}
                pageSize={pageSize}
                total={activeTab.result.total}
                showSizeChanger={false}
                onChange={onPageChange}
              />
            </div>
          </div>
        </>
      )}

      <style jsx global>{`
        .proposal-table .ant-table-thead > tr > th {
          background: #f8fafc;
          font-weight: 600;
          color: #475569;
        }
        .proposal-table .row-highlight-pending > td {
          background: #fffbeb !important;
        }
        .proposal-table .row-highlight-approve > td {
          background: #eff6ff !important;
        }
        .proposal-table .ant-table-tbody > tr:hover > td {
          background: #fff7ed !important;
        }
      `}</style>
    </div>
  );
}

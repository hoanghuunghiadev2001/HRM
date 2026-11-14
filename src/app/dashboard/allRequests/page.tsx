/* eslint-disable @typescript-eslint/no-unused-vars */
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
  Badge,
  Button,
  DatePicker,
  Empty,
  Input,
  message,
  Pagination,
  Select,
  Table,
  TreeSelect,
} from "antd";
import type { TableProps } from "antd";
import {
  CalendarOutlined,
  CheckCircleFilled,
  ClockCircleOutlined,
  EyeOutlined,
  FilterOutlined,
  IdcardOutlined,
  ReloadOutlined,
  ScheduleOutlined,
  SearchOutlined,
  ShopOutlined,
  SolutionOutlined,
  UserOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import type { Dayjs } from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";

import {
  AllRequests,
  fetchLeaveRequests,
  RequestLeave,
} from "@/components/api";
import ModalLoading from "@/components/modalLoading";
import { StatusLeave } from "@/components/function";
import ModalDetailLeave from "@/components/modalDetailLeave";
import ModalNeedApproved, {
  ApproveRequestPayload,
} from "@/components/modalNeedApproved";
import ModalCalendarLeave from "@/components/modalCalendarLeave";
import ExportLeaveRequests from "@/components/exportLeave";
import { Department } from "@/lib/interface";
import { useAppSelector } from "@/store/hook";

dayjs.extend(utc);
dayjs.extend(timezone);

export interface ApproverInfo {
  name: string | null;
  employeeCode: string | null;
  departmentName: string | null;
  positionName: string | null;
  stepLevel: number;
  approvedAt: string | null; // ISO string
}

// Một người duyệt trong 1 cấp (kèm trạng thái pending/approved/rejected/revoked)
export interface ApprovalChainApprover {
  name: string | null;
  employeeCode: string | null;
  departmentName: string | null;
  positionName: string | null;
  status: "pending" | "approved" | "rejected" | "revoked";
  approvedAt: string | null;
}

// Một cấp duyệt (level) trong chuỗi phê duyệt, gồm nhiều người duyệt song song
export interface ApprovalChainStep {
  stepId: number;
  level: number;
  status: "pending" | "approved" | "rejected" | "revoked";
  approvedAt: string | null;
  approvers: ApprovalChainApprover[];
}

export interface PendingApprovalItem {
  stepId: number; // ID của step hiện tại
  leaveRequestId: number; // ID đơn nghỉ phép
  employeeId: number; // ID nhân viên gửi đơn
  employeeName: string | null; // Tên nhân viên
  employeeCode: string | null; // Mã nhân viên
  leaveType: string; // Loại phép
  startDate: string; // ISO string
  endDate: string; // ISO string
  totalHours: number;
  reason: string | null;
  status: string; // Trạng thái step hiện tại
  department: string | null; // Tên phòng ban
  position: string | null; // Tên chức vụ
  currentStepLevel: number; // Level step hiện tại
  handoverFileId: string | null;
  approversWhoApproved?: ApproverInfo[]; // (giữ lại để tương thích ngược)
  approvalChain?: ApprovalChainStep[]; // toàn bộ chuỗi phê duyệt, mọi cấp
}

export interface dataNeedApprove {
  leaveRequest: LeaveRequestNeedApprove;
  approversWhoApproved: ApproversWhoApproved[];
}
export interface ApproversWhoApproved {
  name: string;
  employeeCode: string;
  approvedAt: string;
  stepLevel: number;
  departmentName: string;
  positionName: string;
}

export interface LeaveRequestNeedApprove {
  id: number;
  employeeId: number;
  leaveType: string;
  startDate: string;
  endDate: string;
  totalHours: number;
  reason: string;
  status: string;
  approvedBy: any;
  approvedAt: any;
  createdAt: string;
  approvalSteps: ApprovalStepNeedApprove[];
  employee: EmployeeNeedApprove;
}

export interface ApprovalStepNeedApprove {
  id: number;
  leaveRequestId: number;
  level: number;
  status: string;
  approvedAt: any;
  approvers: any[];
}

export interface EmployeeNeedApprove {
  id: number;
  name: string;
  employeeCode: string;
  workInfo: WorkInfoNeedApprove;
}

export interface WorkInfoNeedApprove {
  department: Department;
  position: PositionNeedApprove;
}

export interface DepartmentNeedApprove {
  id: number;
  name: string;
  abbreviation: string;
  createdAt: string;
  updatedAt: string;
  headId: any;
  directorId: any;
}

export interface PositionNeedApprove {
  id: number;
  name: string;
  level: number;
  departmentId: number;
  createdAt: string;
  updatedAt: string;
}

interface DataType {
  key: string;
  id: number;
  MSNV: string;
  name: string;
  startDate: string;
  endDate: string;
  totalHours: string;
  leaveType: string;
  status: string;
  approvers: string;
}

/* ------------------------------ Constants ------------------------------ */

const TZ = "Asia/Ho_Chi_Minh";
const API_DATE_FORMAT = "YYYY-MM-DD";
const DISPLAY_FORMAT = "DD/MM/YYYY HH:mm";

const BRAND_OPTIONS = [
  { value: "TBD", label: "TBD — Bình Dương" },
  { value: "TMP", label: "TMP — Mỹ Phước" },
];

interface Filters {
  msnv: string;
  name: string;
  department?: string;
  brand?: string;
  month: Dayjs | null;
  day: Dayjs | null;
}

const EMPTY_FILTERS: Filters = {
  msnv: "",
  name: "",
  department: undefined,
  brand: undefined,
  month: null,
  day: null,
};

/* ----------------------------- Small components ----------------------------- */

function FilterField({
  label,
  className = "",
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label className="text-[13px] font-semibold text-slate-600">
        {label}
      </label>
      {children}
    </div>
  );
}

function MobileRequestCard({
  item,
  onDetail,
}: {
  item: DataType;
  onDetail: (id: number) => void;
}) {
  return (
    <button
      type="button"
      className="block w-full rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-slate-200/70 transition active:scale-[0.99] active:bg-slate-50"
      onClick={() => onDetail(item.id)}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#0f2342] to-[#16325f] text-sm font-bold text-white">
            {item.name?.charAt(0) ?? "?"}
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-slate-900">
              {item.name}
            </div>
            <div className="text-xs text-slate-400">
              {item.MSNV} · #{item.id}
            </div>
          </div>
        </div>
        <StatusLeave status={item.status} />
      </div>

      <div className="mt-3 space-y-1.5 rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
        <div className="flex items-center gap-2">
          <CalendarOutlined className="text-slate-400" />
          <span>
            {item.startDate} → {item.endDate}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <ScheduleOutlined className="text-slate-400" />
            <span className="rounded-md bg-orange-50 px-1.5 py-0.5 font-bold text-[#ff511a]">
              {item.leaveType}
            </span>
          </span>
          <span className="flex items-center gap-2">
            <ClockCircleOutlined className="text-slate-400" />
            {item.totalHours} giờ
          </span>
        </div>
        <div className="flex items-center gap-2 text-slate-500">
          <SolutionOutlined className="text-slate-400" />
          <span className="truncate">{item.approvers || "—"}</span>
        </div>
      </div>
    </button>
  );
}

/* --------------------------------- Page --------------------------------- */

export default function AllRequestPage() {
  const { role, id, departmentID } = useAppSelector((state) => state.user);
  const [messageApi, contextHolder] = message.useMessage();

  // data
  const [data, setData] = useState<AllRequests>();
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [requestsNeedApprove, setRequestsNeedApprove] = useState<
    PendingApprovalItem[]
  >([]);

  // paging
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // filters: `filters` = giá trị đang nhập, `appliedRef` = giá trị đã áp dụng
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const appliedRef = useRef<Filters>(EMPTY_FILTERS);
  const [showFilters, setShowFilters] = useState(false); // chỉ dùng cho mobile

  // modals
  const [modalDetailLeave, setModalDetailLeave] = useState(false);
  const [modalNeedApproved, setModalNeedApproved] = useState(false);
  const [modalCalendarLeave, setModalCalendarLeave] = useState(false);
  const [infoRequestLeave, setInfoRequestLeave] = useState<RequestLeave>();

  const patchFilters = (patch: Partial<Filters>) =>
    setFilters((prev) => ({ ...prev, ...patch }));

  /* ------------------------------- API calls ------------------------------- */

  const fetchData = useCallback(
    async (nextPage: number, nextSize: number, f: Filters) => {
      setLoading(true);
      try {
        const res = await fetchLeaveRequests({
          page: nextPage,
          pageSize: nextSize,
          role,
          department:
            role === "ADMIN" ? f.department : String(departmentID ?? ""),
          employeeCode: f.msnv.trim(),
          name: f.name.trim(),
          status: "",
          // Lọc theo tháng: từ ngày đầu đến ngày cuối của tháng
          startDate: f.day
            ? f.day.format(API_DATE_FORMAT)
            : f.month
              ? f.month.startOf("month").format(API_DATE_FORMAT)
              : "",
          endDate: f.day
            ? f.day.format(API_DATE_FORMAT)
            : f.month
              ? f.month.endOf("month").format(API_DATE_FORMAT)
              : "",
          brand: f.brand ?? "",
        });
        setData(res);
        setTotal(res.total ?? 0);
        setPage(nextPage);
        setPageSize(nextSize);
      } catch (err) {
        console.error("Lỗi tải danh sách phiếu:", err);
        messageApi.error("Không thể tải danh sách phiếu yêu cầu");
      } finally {
        setLoading(false);
      }
    },
    [role, departmentID, messageApi],
  );

  const getPendingApprovals = useCallback(async () => {
    try {
      const res = await fetch("/api/leave/all-requests-need-approve");
      if (!res.ok) throw new Error("Lấy danh sách cần phê duyệt thất bại");
      setRequestsNeedApprove(await res.json());
    } catch (err) {
      console.error(err);
    }
  }, []);

  const loadDepartments = useCallback(async () => {
    try {
      const res = await fetch("/api/departments");
      if (!res.ok) throw new Error("Lấy dữ liệu thất bại");
      setDepartments(await res.json());
    } catch (err) {
      console.error(err);
    }
  }, []);

  const putApprovedRequest = async (payload: ApproveRequestPayload) => {
    const res = await fetch("/api/leave/create-requests", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData?.error || "Phê duyệt thất bại");
    }
    getPendingApprovals();
    return res.json();
  };

  /* -------------------------------- Handlers -------------------------------- */

  const handleSearch = () => {
    appliedRef.current = filters;
    setShowFilters(false);
    fetchData(1, pageSize, filters);
  };

  const handleReset = () => {
    setFilters(EMPTY_FILTERS);
    appliedRef.current = EMPTY_FILTERS;
    fetchData(1, pageSize, EMPTY_FILTERS);
  };

  const handlePageChange = (nextPage: number, nextSize: number) => {
    // đổi pageSize thì quay về trang 1
    const targetPage = nextSize !== pageSize ? 1 : nextPage;
    fetchData(targetPage, nextSize, appliedRef.current);
  };

  const handleOpenDetail = (requestId: number) => {
    setInfoRequestLeave(data?.data?.find((item) => item.id === requestId));
    setModalDetailLeave(true);
  };

  const refreshCurrent = () => fetchData(page, pageSize, appliedRef.current);

  useEffect(() => {
    getPendingApprovals();
    loadDepartments();
    fetchData(1, 10, EMPTY_FILTERS);
  }, [getPendingApprovals, loadDepartments, fetchData]);

  /* ------------------------------ Derived data ------------------------------ */

  const activeFilterCount = useMemo(
    () =>
      [
        filters.msnv,
        filters.name,
        filters.department,
        filters.brand,
        filters.month,
        filters.day,
      ].filter(Boolean).length,
    [filters],
  );

  const treeData = useMemo(
    () =>
      departments.map((dept) => ({
        value: dept.id.toString(),
        title: dept.name.toString(),
        key: dept.id,
        children: dept.positions.map((pos: any) => ({
          value: `${dept.id}-${pos.id}`,
          title: pos.name,
          key: `${dept.id}-${pos.id}`,
        })),
      })),
    [departments],
  );

  const rows: DataType[] = useMemo(
    () =>
      data?.data?.map((item, index) => ({
        key: String((page - 1) * pageSize + index + 1),
        id: item.id,
        MSNV: item.employee.employeeCode,
        name: item.employee.name,
        startDate: dayjs.utc(item.startDate).tz(TZ).format(DISPLAY_FORMAT),
        endDate: dayjs.utc(item.endDate).tz(TZ).format(DISPLAY_FORMAT),
        totalHours: String(item.totalHours),
        leaveType: item.leaveType,
        status: item.status,
        approvers: item.approversSummary ?? "",
      })) ?? [],
    [data, page, pageSize],
  );

  const columns: TableProps<DataType>["columns"] = [
    {
      title: "STT",
      dataIndex: "key",
      width: 56,
      align: "center",
      render: (v) => <span className="text-slate-400">{v}</span>,
    },
    {
      title: "Nhân viên",
      dataIndex: "name",
      width: 220,
      render: (text, record) => (
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#0f2342] to-[#16325f] text-sm font-bold text-white">
            {text?.charAt(0) ?? "?"}
          </div>
          <div className="min-w-0 leading-tight">
            <div className="truncate font-semibold text-slate-900">{text}</div>
            <div className="text-xs text-slate-400">
              {record.MSNV} · #{record.id}
            </div>
          </div>
        </div>
      ),
    },
    {
      title: "Thời gian nghỉ",
      key: "range",
      width: 300,
      render: (_, r) => (
        <span className="text-slate-700">
          {r.startDate} <span className="text-slate-300">→</span> {r.endDate}
        </span>
      ),
    },
    {
      title: "Giờ",
      dataIndex: "totalHours",
      width: 70,
      align: "center",
    },
    {
      title: "Loại phép",
      dataIndex: "leaveType",
      width: 100,
      render: (v) => (
        <span className="rounded-md bg-orange-50 px-2 py-0.5 text-xs font-bold text-[#ff511a]">
          {v}
        </span>
      ),
    },
    {
      title: "Trạng thái",
      dataIndex: "status",
      width: 130,
      render: (status) => <StatusLeave status={status} />,
    },
    {
      title: "Người phê duyệt",
      dataIndex: "approvers",
      width: 190,
      render: (text) => <span className="text-slate-500">{text || "—"}</span>,
    },
    {
      title: "",
      key: "action",
      width: 100,
      align: "center",
      fixed: "right",
      render: (_, record) => (
        <Button
          type="text"
          size="small"
          icon={<EyeOutlined />}
          className="!font-medium !text-[#ff511a] hover:!bg-orange-50"
          onClick={(e) => {
            e.stopPropagation();
            handleOpenDetail(record.id);
          }}
        >
          Chi tiết
        </Button>
      ),
    },
  ];

  /* ---------------------------------- Render ---------------------------------- */

  const filterBody = (
    <div className="grid grid-cols-1 gap-3 min-[560px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      <FilterField label="MSNV">
        <Input
          size="large"
          prefix={<IdcardOutlined className="text-slate-400" />}
          placeholder="Mã số NV"
          allowClear
          value={filters.msnv}
          onChange={(e) => patchFilters({ msnv: e.target.value })}
          onPressEnter={handleSearch}
        />
      </FilterField>

      {/* Mobile đã có ô tìm tên ở hàng trên */}
      <FilterField label="Tên NV" className="hidden md:flex">
        <Input
          size="large"
          prefix={<UserOutlined className="text-slate-400" />}
          placeholder="Tên nhân viên"
          allowClear
          value={filters.name}
          onChange={(e) => patchFilters({ name: e.target.value })}
          onPressEnter={handleSearch}
        />
      </FilterField>

      <FilterField label="Tháng nghỉ">
        <DatePicker
          size="large"
          picker="month"
          className="!w-full"
          placeholder="Chọn tháng"
          format="MM/YYYY"
          allowClear
          value={filters.month}
          onChange={(month) => patchFilters({ month, day: null })}
        />
      </FilterField>

      <FilterField label="Ngày nghỉ">
        <DatePicker
          size="large"
          className="!w-full"
          placeholder="Chọn ngày"
          format="DD/MM/YYYY"
          allowClear
          value={filters.day}
          onChange={(day) => patchFilters({ day, month: null })}
        />
      </FilterField>

      <FilterField label="Chi nhánh">
        <Select
          size="large"
          className="!w-full"
          placeholder="Tất cả"
          allowClear
          suffixIcon={<ShopOutlined className="text-slate-400" />}
          value={filters.brand}
          onChange={(brand) => patchFilters({ brand: brand ?? undefined })}
          options={BRAND_OPTIONS}
        />
      </FilterField>

      {role === "ADMIN" && (
        <FilterField label="Bộ phận">
          <TreeSelect
            size="large"
            showSearch
            allowClear
            className="!w-full"
            placeholder="Phòng ban"
            value={filters.department}
            treeData={treeData}
            treeNodeFilterProp="title"
            treeDefaultExpandAll={false}
            styles={{ popup: { root: { maxHeight: 400, overflow: "auto" } } }}
            onChange={(department) => patchFilters({ department })}
          />
        </FilterField>
      )}
    </div>
  );

  const actionBar = (
    <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
      <Button
        icon={<ReloadOutlined />}
        size="large"
        disabled={activeFilterCount === 0}
        onClick={handleReset}
        className="max-sm:flex-1"
      >
        Xóa lọc
      </Button>

      {(role === "ADMIN" || role === "MANAGER") && (
        <Button
          icon={<ScheduleOutlined />}
          size="large"
          onClick={() => setModalCalendarLeave(true)}
          className="max-sm:flex-1"
        >
          Xem DS nghỉ
        </Button>
      )}

      {role === "ADMIN" && <ExportLeaveRequests />}

      <Button
        type="primary"
        size="large"
        icon={<SearchOutlined />}
        className="font-semibold max-sm:!w-full"
        onClick={handleSearch}
      >
        Tìm kiếm
      </Button>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-[1500px]">
      <ModalNeedApproved
        open={modalNeedApproved}
        allRequestsApproved={requestsNeedApprove}
        putApprovedRequest={putApprovedRequest}
        onClose={() => {
          setModalNeedApproved(false);
          getPendingApprovals();
          refreshCurrent();
        }}
      />
      <ModalCalendarLeave
        open={modalCalendarLeave}
        onClose={() => setModalCalendarLeave(false)}
      />
      <ModalDetailLeave
        open={modalDetailLeave}
        infoRequetLeave={infoRequestLeave}
        title="Chi Tiết Đơn Xin Phép"
        onClose={() => {
          setModalDetailLeave(false);
          refreshCurrent();
        }}
      />
      <ModalLoading isOpen={loading} />
      {contextHolder}

      {/* ============ Header ============ */}
      <div className="mb-4 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0f2342] to-[#16325f] text-lg text-white shadow-lg shadow-slate-900/20">
            <SolutionOutlined />
          </div>
          <div>
            <h2 className="m-0 text-xl font-bold text-slate-900 sm:text-2xl">
              Danh sách phiếu yêu cầu
            </h2>
            <p className="m-0 text-sm text-slate-500">
              Quản lý nghỉ phép · tra cứu và phê duyệt
            </p>
          </div>
        </div>

        <Badge
          count={requestsNeedApprove.length}
          overflowCount={99}
          offset={[-6, 6]}
          color="#dc2626"
          className="block w-full sm:inline-block sm:w-auto"
        >
          <Button
            type="primary"
            size="large"
            icon={<CheckCircleFilled />}
            className="w-full rounded-xl px-6 font-semibold shadow-lg shadow-orange-500/25 sm:w-auto"
            onClick={() => setModalNeedApproved(true)}
          >
            Phê duyệt
          </Button>
        </Badge>
      </div>

      {/* ============ Bộ lọc ============ */}
      <div className="mb-4 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-200/70 sm:p-5">
        {/* Desktop: tiêu đề */}
        <div className="hidden items-center gap-2 md:flex">
          <FilterOutlined className="text-[#ff511a]" />
          <span className="text-[15px] font-bold text-slate-900">
            Bộ lọc tìm kiếm
          </span>
          {activeFilterCount > 0 && (
            <span className="rounded-full bg-[#ff511a] px-2 py-px text-[11px] font-semibold text-white">
              {activeFilterCount} đang chọn
            </span>
          )}
        </div>

        {/* Mobile: tìm nhanh + nút lọc */}
        <div className="flex items-center gap-2 md:hidden">
          <Input
            size="large"
            allowClear
            prefix={<SearchOutlined className="text-slate-400" />}
            placeholder="Tìm theo tên nhân viên..."
            value={filters.name}
            onChange={(e) => patchFilters({ name: e.target.value })}
            onPressEnter={handleSearch}
          />
          <Button
            size="large"
            icon={<FilterOutlined />}
            onClick={() => setShowFilters((v) => !v)}
            className="relative shrink-0 rounded-xl"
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
          className={`${showFilters ? "block" : "hidden"} mt-3 md:mt-4 md:block`}
        >
          {filterBody}
          {actionBar}
        </div>
      </div>

      {/* ============ Kết quả ============ */}
      <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 md:px-5">
          <span className="text-[13px] text-slate-500">
            Tổng cộng <span className="font-bold text-slate-900">{total}</span>{" "}
            phiếu
            {appliedRef.current.day ? (
              <>
                {" "}
                · ngày{" "}
                <span className="font-semibold text-slate-900">
                  {appliedRef.current.day.format("DD/MM/YYYY")}
                </span>
              </>
            ) : appliedRef.current.month ? (
              <>
                {" "}
                · tháng{" "}
                <span className="font-semibold text-slate-900">
                  {appliedRef.current.month.format("MM/YYYY")}
                </span>
              </>
            ) : null}
          </span>
        </div>

        {/* Desktop / tablet: bảng */}
        <div className="leave-table hidden md:block">
          <Table<DataType>
            rowKey="id"
            columns={columns}
            dataSource={rows}
            pagination={false}
            scroll={{ x: 1100 }}
            onRow={(record) => ({
              onClick: () => handleOpenDetail(record.id),
              className: "cursor-pointer",
            })}
            locale={{ emptyText: <Empty description="Không có phiếu nào" /> }}
          />
        </div>

        {/* Mobile: danh sách thẻ */}
        <div className="flex flex-col gap-3 bg-slate-50 p-3 md:hidden">
          {rows.length === 0 ? (
            <Empty description="Không có phiếu nào" className="!py-8" />
          ) : (
            rows.map((item) => (
              <MobileRequestCard
                key={item.id}
                item={item}
                onDetail={handleOpenDetail}
              />
            ))
          )}
        </div>

        <div className="border-t border-slate-100 px-4 py-3 md:px-5">
          <div className="hidden md:block">
            <Pagination
              align="end"
              current={page}
              pageSize={pageSize}
              total={total}
              showSizeChanger
              onChange={handlePageChange}
            />
          </div>
          <div className="flex justify-center md:hidden">
            <Pagination
              simple
              size="small"
              current={page}
              pageSize={pageSize}
              total={total}
              showSizeChanger={false}
              onChange={handlePageChange}
            />
          </div>
        </div>
      </div>

      <style jsx global>{`
        .leave-table .ant-table-thead > tr > th {
          background: #f8fafc;
          color: #475569;
          font-weight: 600;
          font-size: 13px;
          white-space: nowrap;
        }
        .leave-table .ant-table-thead > tr > th::before {
          display: none;
        }
        .leave-table .ant-table-tbody > tr:hover > td {
          background: #fff7ed !important;
        }
      `}</style>
    </div>
  );
}

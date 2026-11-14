/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Button,
  DatePicker,
  Input,
  Pagination,
  Popconfirm,
  Table,
  TreeSelect,
  message,
} from "antd";
import type { TableProps } from "antd";
import {
  CalendarDays,
  Download,
  History,
  IdCard,
  RotateCcw,
  Search,
  Trash2,
  User,
  Users,
  Building2,
  Clock,
} from "lucide-react";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import customParseFormat from "dayjs/plugin/customParseFormat";
import ModalLoading from "@/components/modalLoading";
import { fetchAttendances } from "@/lib/api";
import { AttendanceResponse2, Department } from "@/lib/interface";
import { useAppSelector } from "@/store/hook";
import { formatDateTime } from "@/utils/formatDateTime";

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(customParseFormat);

const TZ = "Asia/Ho_Chi_Minh";
const DEFAULT_AVATAR = "/storage/avt-default.webp";
const { RangePicker } = DatePicker;

const PRIMARY_BTN =
  "!border-none !bg-[#ff511a] !font-semibold !text-white !shadow-lg !shadow-orange-500/25 hover:!bg-[#e8460f]";

// Style header bảng (thay cho antd-style)
const TABLE_CLS =
  "[&_.ant-table-thead>tr>th]:!bg-slate-50 [&_.ant-table-thead>tr>th]:!text-[13px] [&_.ant-table-thead>tr>th]:!font-semibold [&_.ant-table-thead>tr>th]:!text-slate-600 [&_.ant-table-thead>tr>th]:before:!hidden [&_.ant-table-tbody>tr>td]:!text-[13.5px] [&_.ant-table-tbody>tr:hover>td]:!bg-orange-50/40";

interface DataType {
  key: string;
  employeeId: number;
  employeeCode: string;
  avatar: string;
  employeeName?: string;
  department: string;
  position: string;
  date: string;
  firstCheckIn: string;
  lastCheckOut?: string;
  totalHours?: number;
}

export interface ImportHistory {
  id: number;
  filename: string;
  importedAt: string;
  recordCount: number;
  importedBy: ImportedBy | null;
}

export interface ImportedBy {
  code: string;
  name: string;
}

interface Filters {
  msnv: string;
  name: string;
  dept?: string;
  from: string;
  to: string;
}

/* ---------- Thành phần nhỏ dùng lại ---------- */
const FieldLabel = ({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}) => (
  <span className="mb-1.5 inline-flex items-center gap-1.5 text-[13px] font-semibold text-slate-600">
    <span className="text-slate-400">{icon}</span>
    {children}
  </span>
);

const Avatar = ({ src, size = 32 }: { src?: string; size?: number }) => (
  <img
    src={src || DEFAULT_AVATAR}
    alt="avatar"
    width={size}
    height={size}
    style={{ width: size, height: size }}
    className="shrink-0 rounded-full object-cover ring-1 ring-slate-200"
    onError={(e) => {
      (e.target as HTMLImageElement).src = DEFAULT_AVATAR;
    }}
  />
);

const Cell = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="rounded-lg bg-slate-50 px-2.5 py-2">
    <div className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">
      {label}
    </div>
    <div className="mt-0.5 text-[13px] font-medium text-slate-800">{value}</div>
  </div>
);

const Dash = () => <span className="text-slate-300">—</span>;

const fmtDay = (date: string) => {
  if (!date) return "-";
  const d = dayjs(date, "HH:mm DD-MM-YYYY");
  return d.isValid() ? d.format("DD/MM/YYYY") : "-";
};

const EmptyState = ({ text }: { text: string }) => (
  <div className="m-4 flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-200 py-12 text-slate-400">
    <Users size={32} />
    <span className="text-sm">{text}</span>
  </div>
);

/* ---------- Trang chính ---------- */
export default function AttendancePage() {
  const { role, department, departmentID, name } = useAppSelector(
    (state) => state.user,
  );

  const [tab, setTab] = useState<"list" | "history">("list");
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [pageSize, setPageSize] = useState(10);
  const [pageTable, setPageTable] = useState(1);
  const [totalTable, setTotalTable] = useState(0);
  const [meta, setMeta] = useState({ page: 1, size: 10 }); // để tính STT đúng theo dữ liệu đang hiển thị

  const [filterName, setFilterName] = useState("");
  const [filterMSNV, setFilterMSNV] = useState("");
  const [filterDepartment, setFilterDepartment] = useState<string>();

  const [defaultStart] = useState(() => dayjs().tz(TZ).startOf("month"));
  const [defaultEnd] = useState(() => dayjs().tz(TZ));
  const [timeStart, setTimeStart] = useState(defaultStart.format("YYYY-MM-DD"));
  const [timeEnd, setTimeEnd] = useState(defaultEnd.format("YYYY-MM-DD"));
  const [rangeValue, setRangeValue] = useState<
    [dayjs.Dayjs, dayjs.Dayjs] | null
  >([defaultStart, defaultEnd]);

  const [listAttendance, setListAttendance] = useState<AttendanceResponse2>();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [importHistory, setImportHistory] = useState<ImportHistory[]>([]);

  const reqId = useRef(0);

  const treeData = useMemo(
    () =>
      departments.map((dept) => ({
        value: dept.id.toString(),
        title: dept.name.toString(),
        key: dept.id,
        children: (dept.positions ?? []).map((pos: any) => ({
          value: `${dept.id}-${pos.id}`,
          title: ` ${pos.name}`,
          key: `${dept.id}-${pos.id}`,
        })),
      })),
    [departments],
  );

  const currentFilters = (): Filters => ({
    msnv: filterMSNV,
    name: filterName,
    dept: filterDepartment,
    from: timeStart,
    to: timeEnd,
  });

  // Nhận filters làm tham số → không bị đọc state cũ (lỗi "Xóa lọc" trước đây)
  const loadData = useCallback(
    async (page: number, size: number, f: Filters) => {
      const myReq = ++reqId.current;
      setLoading(true);
      try {
        const res = await fetchAttendances({
          msnv: f.msnv,
          name: role === "USER" ? (name ?? "") : f.name,
          department: role === "ADMIN" ? f.dept : (departmentID ?? ""),
          fromDate: f.from,
          toDate: f.to,
          page,
          pageSize: size,
        });
        if (myReq !== reqId.current) return; // bỏ kết quả của request cũ
        if (res.status === 1) {
          setListAttendance(res.data);
          setTotalTable(res.data?.total ?? 0);
          setMeta({ page, size });
        } else {
          message.error("Không thể tải dữ liệu chấm công");
        }
      } catch (err) {
        console.error(err);
        if (myReq === reqId.current) message.error("Lỗi kết nối máy chủ");
      } finally {
        if (myReq === reqId.current) setLoading(false);
      }
    },
    [role, name, departmentID],
  );

  const fetchImportHistory = async () => {
    try {
      const res = await fetch("/api/attendance/import");
      if (res.ok) setImportHistory(await res.json());
    } catch (err) {
      console.error(err);
    }
  };

  const fetchDepartments = async () => {
    try {
      const res = await fetch("/api/departments");
      if (!res.ok) throw new Error("Lấy dữ liệu thất bại");
      setDepartments(await res.json());
    } catch (err) {
      console.error(err);
    }
  };

  // Tải song song; phòng ban + lịch sử import chỉ cần cho ADMIN
  useEffect(() => {
    loadData(1, 10, {
      msnv: "",
      name: "",
      dept: undefined,
      from: defaultStart.format("YYYY-MM-DD"),
      to: defaultEnd.format("YYYY-MM-DD"),
    });
    if (role === "ADMIN") {
      fetchDepartments();
      fetchImportHistory();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  const handleSearch = () => {
    setPageTable(1);
    loadData(1, pageSize, currentFilters());
  };

  const handlePageChange = (page: number, size: number) => {
    setPageTable(page);
    setPageSize(size);
    loadData(page, size, currentFilters());
  };

  const handleResetFilters = () => {
    const f: Filters = {
      msnv: "",
      name: "",
      dept: undefined,
      from: defaultStart.format("YYYY-MM-DD"),
      to: defaultEnd.format("YYYY-MM-DD"),
    };
    setFilterMSNV("");
    setFilterName("");
    setFilterDepartment(undefined);
    setRangeValue([defaultStart, defaultEnd]);
    setTimeStart(f.from);
    setTimeEnd(f.to);
    setPageTable(1);
    loadData(1, pageSize, f);
  };

  const changeDate = (dates: any) => {
    if (!dates || dates.length !== 2) {
      setRangeValue(null);
      setTimeStart("");
      setTimeEnd("");
      return;
    }
    setRangeValue(dates);
    setTimeStart(dayjs(dates[0]).tz(TZ).format("YYYY-MM-DD"));
    setTimeEnd(dayjs(dates[1]).tz(TZ).format("YYYY-MM-DD"));
  };

  const hasActiveFilters =
    !!filterMSNV ||
    !!filterName ||
    !!filterDepartment ||
    timeStart !== defaultStart.format("YYYY-MM-DD") ||
    timeEnd !== defaultEnd.format("YYYY-MM-DD");

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const todayVN = dayjs().tz(TZ).format("YYYY-MM-DD");
      const res = await fetch("/api/attendance/export", {
        method: "POST",
        body: JSON.stringify({
          week: todayVN,
          department: role ? "" : (department ?? ""),
        }),
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "attendance.xlsx";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
      message.error("Xuất file thất bại");
    } finally {
      setExporting(false);
    }
  };

  const deleteImportHistory = async (rowId: number) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/attendance/import/${rowId}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("fail");
      message.success("Xóa lịch sử thành công");
      fetchImportHistory();
    } catch {
      message.error("Xóa thất bại");
    } finally {
      setLoading(false);
    }
  };

  const formatted: DataType[] = useMemo(
    () =>
      listAttendance?.data.map((item, index) => ({
        key: String((meta.page - 1) * meta.size + index + 1),
        employeeId: item.employeeId,
        employeeCode: item.employeeCode,
        avatar: item.avatar,
        employeeName: item.employeeName,
        department: item.department,
        position: item.position,
        date: formatDateTime(item.date),
        firstCheckIn: formatDateTime(item.firstCheckIn),
        lastCheckOut: item.lastCheckOut
          ? formatDateTime(item.lastCheckOut ?? "")
          : "",
        totalHours: item.totalHours,
      })) ?? [],
    [listAttendance, meta],
  );

  const columns: TableProps<DataType>["columns"] = [
    {
      title: "STT",
      dataIndex: "key",
      width: 60,
      align: "center",
      render: (v) => <span className="text-slate-400">{v}</span>,
    },
    {
      title: "MSNV",
      dataIndex: "employeeCode",
      width: 90,
      render: (t) => <span className="font-medium text-slate-800">{t}</span>,
    },
    {
      title: "Tên NV",
      dataIndex: "employeeName",
      width: 220,
      render: (_, r) => (
        <div className="flex items-center gap-2.5">
          <Avatar src={r.avatar} />
          <span className="font-semibold text-slate-900">{r.employeeName}</span>
        </div>
      ),
    },
    { title: "Bộ phận", dataIndex: "department", width: 110 },
    { title: "Vị trí", dataIndex: "position", width: 140 },
    {
      title: "Ngày",
      dataIndex: "date",
      width: 110,
      render: (d: string) => fmtDay(d),
    },
    {
      title: "Giờ vào",
      dataIndex: "firstCheckIn",
      width: 140,
      render: (v) => v || <Dash />,
    },
    {
      title: "Giờ ra",
      dataIndex: "lastCheckOut",
      width: 140,
      render: (v) => v || <Dash />,
    },
    {
      title: "Tổng giờ",
      dataIndex: "totalHours",
      width: 90,
      align: "center",
      render: (v) => (
        <span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-semibold text-[#ff511a]">
          {v ?? 0}h
        </span>
      ),
    },
  ];

  const historyColumns: TableProps<ImportHistory>["columns"] = [
    { title: "ID", dataIndex: "id", width: 70 },
    { title: "Tên file", dataIndex: "filename", width: 240, ellipsis: true },
    {
      title: "Người import",
      dataIndex: "importedBy",
      width: 220,
      render: (u) => (u ? `${u.name} (${u.code})` : "N/A"),
    },
    {
      title: "Ngày import",
      dataIndex: "importedAt",
      width: 170,
      render: (v) => dayjs(v).tz(TZ).format("DD/MM/YYYY HH:mm"),
    },
    {
      title: "Số bản ghi",
      dataIndex: "recordCount",
      width: 110,
      align: "center",
    },
    {
      title: "",
      key: "action",
      width: 80,
      align: "center",
      render: (_, r) => (
        <Popconfirm
          title="Bạn có chắc muốn xóa?"
          onConfirm={() => deleteImportHistory(r.id)}
          okText="Xóa"
          cancelText="Hủy"
        >
          <Button danger type="text" icon={<Trash2 size={16} />} />
        </Popconfirm>
      ),
    },
  ];

  const tabBtn = (
    key: "list" | "history",
    icon: React.ReactNode,
    text: string,
  ) => (
    <button
      onClick={() => setTab(key)}
      className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
        tab === key
          ? "bg-[#ff511a] text-white shadow-lg shadow-orange-500/25"
          : "bg-white text-slate-600 ring-1 ring-slate-200/70 hover:bg-slate-50"
      }`}
    >
      {icon}
      {text}
    </button>
  );

  return (
    <div className="mx-auto w-full max-w-[1200px]">
      <ModalLoading isOpen={loading} />

      {/* Tiêu đề + thao tác */}
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
        <div>
          <h2 className="m-0 text-xl font-bold text-slate-900 sm:text-2xl">
            Danh sách chấm công
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Tra cứu giờ vào, giờ ra và tổng giờ làm của nhân viên
          </p>
        </div>

        {role === "ADMIN" && (
          <div className="flex w-full gap-2 sm:w-auto">
            <Button
              onClick={handleExportExcel}
              type="primary"
              loading={exporting}
              icon={<Download size={16} />}
              size="large"
              className={`!rounded-xl flex-1 sm:flex-none ${PRIMARY_BTN}`}
            >
              Xuất file tuần này
            </Button>
          </div>
        )}
      </div>

      {role === "ADMIN" && (
        <div className="mb-4 flex gap-2 overflow-x-auto sm:mb-6">
          {tabBtn("list", <Users size={16} />, "Chấm công")}
          {tabBtn("history", <History size={16} />, "Lịch sử import")}
        </div>
      )}

      {tab === "list" && (
        <div className="space-y-4 sm:space-y-6">
          {/* Bộ lọc */}
          <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
              {role !== "USER" && (
                <div className="flex flex-col lg:col-span-2">
                  <FieldLabel icon={<IdCard size={14} />}>MSNV</FieldLabel>
                  <Input
                    size="large"
                    placeholder="Mã số NV"
                    allowClear
                    value={filterMSNV}
                    onChange={(e) => setFilterMSNV(e.target.value)}
                    onPressEnter={handleSearch}
                  />
                </div>
              )}

              {role !== "USER" && (
                <div className="flex flex-col lg:col-span-3">
                  <FieldLabel icon={<User size={14} />}>Tên NV</FieldLabel>
                  <Input
                    size="large"
                    placeholder="Tên nhân viên"
                    allowClear
                    value={filterName}
                    onChange={(e) => setFilterName(e.target.value)}
                    onPressEnter={handleSearch}
                  />
                </div>
              )}

              <div
                className={`flex flex-col ${
                  role === "USER" ? "lg:col-span-6" : "lg:col-span-4"
                }`}
              >
                <FieldLabel icon={<CalendarDays size={14} />}>
                  Theo ngày
                </FieldLabel>
                <RangePicker
                  size="large"
                  className="!w-full"
                  format="DD/MM/YYYY"
                  value={rangeValue as any}
                  onChange={changeDate}
                  disabledDate={(d) => d.isAfter(dayjs(), "day")}
                />
              </div>

              {role === "ADMIN" && (
                <div className="flex flex-col lg:col-span-3">
                  <FieldLabel icon={<Building2 size={14} />}>
                    Bộ phận
                  </FieldLabel>
                  <TreeSelect
                    showSearch
                    size="large"
                    className="!w-full"
                    value={filterDepartment}
                    styles={{
                      popup: { root: { maxHeight: 400, overflow: "auto" } },
                    }}
                    placeholder="Phòng ban"
                    allowClear
                    treeNodeFilterProp="title"
                    onChange={(v) => setFilterDepartment(v)}
                    treeData={treeData}
                  />
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                size="large"
                icon={<RotateCcw size={15} />}
                disabled={!hasActiveFilters}
                onClick={handleResetFilters}
                className="!rounded-xl"
              >
                Xóa lọc
              </Button>
              <Button
                type="primary"
                size="large"
                icon={<Search size={15} />}
                onClick={handleSearch}
                className={`!rounded-xl ${PRIMARY_BTN}`}
              >
                Tìm kiếm
              </Button>
            </div>
          </div>

          {/* Kết quả */}
          <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-4 sm:px-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-[#ff511a]">
                  <Clock size={20} />
                </div>
                <div>
                  <h3 className="m-0 text-base font-bold text-slate-900 sm:text-lg">
                    Lượt chấm công
                  </h3>
                  <p className="m-0 text-xs text-slate-500">
                    Theo bộ lọc đang chọn
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                {totalTable} lượt
              </span>
            </div>

            {formatted.length === 0 && !loading ? (
              <EmptyState text="Không có dữ liệu chấm công" />
            ) : (
              <>
                {/* Desktop / tablet: bảng */}
                <div className="hidden md:block">
                  <Table<DataType>
                    className={TABLE_CLS}
                    columns={columns}
                    dataSource={formatted}
                    pagination={false}
                    size="middle"
                    scroll={{ x: 1000 }}
                  />
                </div>

                {/* Mobile: danh sách thẻ */}
                <div className="space-y-3 p-3 md:hidden">
                  {formatted.map((r) => (
                    <div
                      key={r.key}
                      className="rounded-xl border border-slate-200 p-3.5"
                    >
                      <div className="flex items-center gap-3">
                        <Avatar src={r.avatar} size={40} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-slate-900">
                            {r.employeeName}
                          </div>
                          <div className="truncate text-xs text-slate-500">
                            {r.employeeCode} · {r.department}
                            {r.position ? ` · ${r.position}` : ""}
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full bg-orange-50 px-2.5 py-1 text-xs font-semibold text-[#ff511a]">
                          {r.totalHours ?? 0}h
                        </span>
                      </div>
                      <div className="mt-3 grid grid-cols-3 gap-2">
                        <Cell label="Ngày" value={fmtDay(r.date)} />
                        <Cell
                          label="Giờ vào"
                          value={r.firstCheckIn || <Dash />}
                        />
                        <Cell
                          label="Giờ ra"
                          value={r.lastCheckOut || <Dash />}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            <div className="flex justify-center border-t border-slate-100 px-3 py-3 md:justify-end md:px-6">
              <Pagination
                current={pageTable}
                pageSize={pageSize}
                total={totalTable}
                onChange={handlePageChange}
                showSizeChanger
                responsive
                size="small"
              />
            </div>
          </div>
        </div>
      )}

      {tab === "history" && role === "ADMIN" && (
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70">
          <div className="flex items-center gap-3 border-b border-slate-100 p-4 sm:px-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-[#ff511a]">
              <History size={20} />
            </div>
            <div>
              <h3 className="m-0 text-base font-bold text-slate-900 sm:text-lg">
                Lịch sử import
              </h3>
              <p className="m-0 text-xs text-slate-500">
                Các file chấm công đã tải lên
              </p>
            </div>
          </div>

          {importHistory.length === 0 ? (
            <EmptyState text="Chưa có lần import nào" />
          ) : (
            <>
              <div className="hidden md:block">
                <Table<ImportHistory>
                  className={TABLE_CLS}
                  rowKey="id"
                  columns={historyColumns}
                  dataSource={importHistory}
                  pagination={{ pageSize: 10, hideOnSinglePage: true }}
                  size="middle"
                  scroll={{ x: 800 }}
                />
              </div>

              <div className="space-y-3 p-3 md:hidden">
                {importHistory.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-xl border border-slate-200 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="break-all text-sm font-semibold text-slate-900">
                          {h.filename}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {h.importedBy
                            ? `${h.importedBy.name} (${h.importedBy.code})`
                            : "N/A"}
                        </div>
                      </div>
                      <Popconfirm
                        title="Bạn có chắc muốn xóa?"
                        onConfirm={() => deleteImportHistory(h.id)}
                        okText="Xóa"
                        cancelText="Hủy"
                      >
                        <Button
                          danger
                          type="text"
                          icon={<Trash2 size={16} />}
                        />
                      </Popconfirm>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <Cell
                        label="Ngày import"
                        value={dayjs(h.importedAt)
                          .tz(TZ)
                          .format("DD/MM/YYYY HH:mm")}
                      />
                      <Cell label="Số bản ghi" value={h.recordCount} />
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

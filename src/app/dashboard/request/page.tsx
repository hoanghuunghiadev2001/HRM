/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useMemo, useState } from "react";
import React from "react";
import { message, Table } from "antd";
import type { TableProps } from "antd";
import { ListRequestLeave } from "@/components/api";
import ModalLoading from "@/components/modalLoading";
import { StatusLeave } from "@/components/function";
import ModalDetailLeave from "@/components/modalDetailLeave";
import {
  CalendarDays,
  ChevronRight,
  Clock,
  FileText,
  Inbox,
  Plus,
} from "lucide-react";
import ModalCreateNewRequest from "@/components/modalCreateNewRequest";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import LeaveStatsPanel from "@/components/LeaveStatsPanel";
import {
  LEAVE_LABEL,
  LeaveDayInput,
  leaveTypesOf,
  summarizeLeaveDays,
} from "@/lib/leave-shared";

// Extend plugin cho dayjs
dayjs.extend(utc);
dayjs.extend(timezone);

// Interface cho dữ liệu table
interface DataType {
  key: string;
  id: number;
  name: string;
  startDate: string;
  endDate: string;
  totalHours: string;
  leaveType: string;
  leaveTypes: string[];
  daysSummary: string;
  status: string;
}

export interface CreateLeavePayload {
  employeeId: number;
  days: LeaveDayInput[];
  reason: string;
  approverIds: number[];
  handoverFile?: File | null; // ← thêm file
}

const STATUS_FILTERS = [
  { key: "all", label: "Tất cả" },
  { key: "pending", label: "Đang chờ" },
  { key: "approved", label: "Đã duyệt" },
  { key: "rejected", label: "Từ chối" },
  { key: "revoked", label: "Đã rút" },
];

export default function RequestPage() {
  const [myRequestsLeave, setMyRequetsLeave] = useState<ListRequestLeave>();
  const [loading, setLoading] = useState<boolean>(false);
  const [modalDetailLeave, setModalDetailLeave] = useState<boolean>(false);
  const [infoRequetLeave, setInfoRequestLeave] = useState<any>();
  const [createRequest, setCreateRequest] = useState<boolean>(false);
  const [filter, setFilter] = useState<string>("all");
  const [messageApi, contextHolder] = message.useMessage();
  const [statsKey, setStatsKey] = useState(0);

  // API lấy thông tin nghỉ
  const getRequestsLeave = async () => {
    setLoading(true);
    const res = await fetch("/api/leave/my-requests");
    if (res.ok) {
      const data = await res.json();
      setMyRequetsLeave(data);
      setStatsKey((k) => k + 1);
    } else {
      console.error("Lỗi khi lấy dữ liệu:", res.statusText);
    }
    setLoading(false);
  };

  // Chuyển đổi dữ liệu cho table
  const formatted: DataType[] = useMemo(
    () =>
      myRequestsLeave?.map((item, index) => ({
        key: (index + 1).toString(),
        id: item.id,
        name: item.employee.name,
        startDate: dayjs
          .utc(item.startDate)
          .tz("Asia/Ho_Chi_Minh")
          .format("HH:mm DD/MM/YYYY"),
        endDate: dayjs
          .utc(item.endDate)
          .tz("Asia/Ho_Chi_Minh")
          .format("HH:mm DD/MM/YYYY"),
        totalHours: item.totalHours.toString(),
        leaveType: item.leaveType,
        leaveTypes: leaveTypesOf(item as any),
        daysSummary: summarizeLeaveDays((item as any).days),
        status: item.status,
      })) || [],
    [myRequestsLeave],
  );

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: formatted.length };
    formatted.forEach((i) => (c[i.status] = (c[i.status] || 0) + 1));
    return c;
  }, [formatted]);

  const filtered = useMemo(
    () =>
      filter === "all"
        ? formatted
        : formatted.filter((i) => i.status === filter),
    [formatted, filter],
  );

  // Xem chi tiết đơn
  const DetailRequetsLeave = (id: number) => {
    const item = myRequestsLeave?.find((item) => item.id === id);
    setInfoRequestLeave(item);
    setModalDetailLeave(true);
  };

  // Cấu hình cột table
  const columns: TableProps<DataType>["columns"] = [
    { title: "STT", dataIndex: "key", width: 64, align: "center" },
    {
      title: "Tên",
      dataIndex: "name",
      width: 160,
      render: (v) => <span className="font-semibold text-slate-800">{v}</span>,
    },
    {
      title: "Loại phép",
      dataIndex: "leaveTypes",
      width: 170,
      render: (types: string[]) => (
        <div className="flex flex-wrap items-center gap-1.5">
          {types.map((t) => (
            <span
              key={t}
              className="rounded-md bg-orange-50 px-2 py-0.5 text-xs font-bold text-[#ff511a]"
              title={LEAVE_LABEL[t]}
            >
              {t}
            </span>
          ))}
          {types.length === 1 && (
            <span className="text-slate-500">
              {LEAVE_LABEL[types[0]] ?? ""}
            </span>
          )}
        </div>
      ),
    },
    {
      title: "Ngày nghỉ",
      width: 300,
      render: (_, r) =>
        r.daysSummary ? (
          <span className="text-slate-700">{r.daysSummary}</span>
        ) : (
          <span className="text-slate-600">
            {r.startDate} → {r.endDate}
          </span>
        ),
    },
    {
      title: "Giờ",
      dataIndex: "totalHours",
      width: 80,
      align: "center",
    },
    {
      title: "Trạng thái",
      dataIndex: "status",
      width: 130,
      render: (status) => <StatusLeave status={status} />,
    },
    {
      title: "",
      width: 90,
      align: "center",
      render: (_, record) => (
        <a
          className="font-medium !text-[#ff511a]"
          onClick={(e) => {
            e.stopPropagation();
            DetailRequetsLeave(record.id);
          }}
        >
          Chi tiết
        </a>
      ),
    },
  ];

  // Tạo đơn mới — gửi multipart/form-data (data JSON + file)
  const CreateRequestLeave = async (payload: CreateLeavePayload) => {
    try {
      setLoading(true);

      // Tách file ra để gửi riêng
      const { handoverFile, ...rest } = payload as any;

      const formData = new FormData();
      formData.append("data", JSON.stringify({ payload: rest }));

      if (handoverFile) {
        formData.append("handoverFile", handoverFile);
      }

      const res = await fetch("/api/leave/create-requests", {
        method: "POST",
        body: formData,
        // NOTE: không set Content-Type — browser tự đặt multipart boundary
      });

      const data = await res.json();
      if (!res.ok) {
        messageApi.error(data.error || data.message || "Gửi đơn nghỉ thất bại");
      } else {
        messageApi.success("Gửi đơn nghỉ thành công");
        setCreateRequest(false);
        getRequestsLeave();
      }
    } catch (err) {
      console.error(err);
      messageApi.error("Lỗi gửi đơn nghỉ");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    getRequestsLeave();
  }, []);

  return (
    <div className="mx-auto w-full max-w-[1400px]">
      {contextHolder}
      {/* Modal */}
      <ModalCreateNewRequest
        onClose={() => setCreateRequest(false)}
        open={createRequest}
        createRequestLeave={CreateRequestLeave}
      />
      <ModalDetailLeave
        infoRequetLeave={infoRequetLeave}
        onClose={() => {
          setModalDetailLeave(false);
          getRequestsLeave();
        }}
        open={modalDetailLeave}
        title="Chi Tiết Đơn Xin Phép"
      />
      <ModalLoading isOpen={loading} />

      {/* Header */}
      <div className="mb-4 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0f2342] to-[#16325f] text-white shadow-lg shadow-slate-900/20">
            <FileText size={20} />
          </div>
          <div>
            <h2 className="m-0 text-xl font-bold text-slate-900 sm:text-2xl">
              Phiếu yêu cầu
            </h2>
            <p className="m-0 text-sm text-slate-500">
              Đơn xin phép của bạn và trạng thái phê duyệt
            </p>
          </div>
        </div>

        <button
          onClick={() => setCreateRequest(true)}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#ff511a] px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-orange-500/25 transition hover:bg-[#e8460f] active:scale-[0.98] sm:w-auto"
        >
          <Plus size={18} />
          Tạo phiếu yêu cầu
        </button>
      </div>

      <LeaveStatsPanel refreshKey={statsKey} />

      {/* Bộ lọc trạng thái */}
      <div className="-mx-3 mb-4 flex gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {STATUS_FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${
                active
                  ? "bg-slate-900 text-white shadow-md"
                  : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
              }`}
            >
              {f.label}
              <span
                className={`rounded-full px-1.5 text-xs font-semibold ${
                  active
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 text-slate-500"
                }`}
              >
                {counts[f.key] ?? 0}
              </span>
            </button>
          );
        })}
      </div>

      {/* Nội dung */}
      {filtered.length === 0 && !loading ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl bg-white py-16 text-slate-400 shadow-sm ring-1 ring-slate-200/70">
          <Inbox size={40} />
          <span className="text-sm">Chưa có phiếu yêu cầu nào</span>
        </div>
      ) : (
        <>
          {/* Desktop / tablet: bảng */}
          <div className="hidden overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70 md:block">
            <Table<DataType>
              columns={columns}
              dataSource={filtered}
              pagination={{ pageSize: 12, hideOnSinglePage: true }}
              scroll={{ x: 900 }}
              onRow={(record) => ({
                onClick: () => DetailRequetsLeave(record.id),
                className: "cursor-pointer",
              })}
            />
          </div>

          {/* Mobile: danh sách thẻ */}
          <div className="space-y-3 md:hidden">
            {filtered.map((item) => (
              <button
                key={item.id}
                onClick={() => DetailRequetsLeave(item.id)}
                className="block w-full rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-slate-200/70 transition active:scale-[0.99] active:bg-slate-50"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-sm font-bold text-[#ff511a]">
                      {item.leaveTypes.length > 1 ? "+" : item.leaveType}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-900">
                        {item.leaveTypes
                          .map((t) => LEAVE_LABEL[t] ?? t)
                          .join(", ")}
                      </div>
                      <div className="truncate text-xs text-slate-500">
                        {item.name}
                      </div>
                    </div>
                  </div>
                  <StatusLeave status={item.status} />
                </div>

                <div className="mt-3 space-y-1.5 rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
                  {item.daysSummary ? (
                    <div className="flex items-center gap-2">
                      <CalendarDays size={13} className="text-slate-400" />
                      <span>{item.daysSummary}</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2">
                        <CalendarDays size={13} className="text-slate-400" />
                        <span>Từ {item.startDate}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <CalendarDays size={13} className="text-slate-400" />
                        <span>Đến {item.endDate}</span>
                      </div>
                    </>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
                    <Clock size={13} className="text-slate-400" />
                    Tổng {item.totalHours} giờ
                  </span>
                  <span className="inline-flex items-center gap-0.5 font-semibold text-[#ff511a]">
                    Chi tiết <ChevronRight size={14} />
                  </span>
                </div>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

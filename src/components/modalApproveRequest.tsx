/* eslint-disable @typescript-eslint/no-explicit-any */
import LeaveDaysTable from "./LeaveDaysTable";
import { LeaveDayRecord } from "@/lib/leave-shared";
import React, { useEffect, useState } from "react";
import { Button, Calendar, Drawer, Spin } from "antd";
import dayjs, { Dayjs } from "dayjs";
import TextArea from "antd/es/input/TextArea";

import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import isSameOrAfter from "dayjs/plugin/isSameOrAfter";
import isSameOrBefore from "dayjs/plugin/isSameOrBefore";
import {
  CalendarOutlined,
  CheckCircleFilled,
  ClockCircleFilled,
  CloseCircleFilled,
  DownloadOutlined,
  FileTextOutlined,
  IdcardOutlined,
  TeamOutlined,
  UserOutlined,
} from "@ant-design/icons";

dayjs.extend(isSameOrAfter);
dayjs.extend(isSameOrBefore);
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
  days?: LeaveDayRecord[];
  reason: string | null;
  status: string; // Trạng thái step hiện tại
  department: string | null; // Tên phòng ban
  position: string | null; // Tên chức vụ
  currentStepLevel: number; // Level step hiện tại
  handoverFileId: string | null;
  approversWhoApproved?: ApproverInfo[]; // (giữ lại để tương thích ngược)
  approvalChain?: ApprovalChainStep[]; // toàn bộ chuỗi phê duyệt, mọi cấp
}

interface ModalApproveRequestProps {
  open: boolean;
  onClose: () => void;
  requestApprove?: PendingApprovalItem;
  putApprovedRequest: (
    decision: "approved" | "rejected",
    comment?: string,
  ) => void;
}

interface LeaveCount {
  date: string;
  count: number;
}

// ===== Cấu hình hiển thị =====
const LEAVE_TYPE_LABELS: Record<string, string> = {
  PN: "Phép năm",
  NB: "Nghỉ bù",
  PC: "Phép cưới",
  Cgt: "Công tác",
  PB: "Phép bệnh",
  TS: "Thai sản",
  PR: "Phép riêng",
  PT: "Phép tang",
};

const APPROVER_STATUS_CONFIG: Record<
  string,
  { dot: string; pill: string; text: string; icon: React.ReactNode }
> = {
  approved: {
    dot: "text-green-500",
    pill: "bg-green-50 text-green-700",
    text: "Đã duyệt",
    icon: <CheckCircleFilled />,
  },
  pending: {
    dot: "text-amber-500",
    pill: "bg-amber-50 text-amber-700",
    text: "Đang chờ",
    icon: <ClockCircleFilled />,
  },
  rejected: {
    dot: "text-red-500",
    pill: "bg-red-50 text-red-600",
    text: "Từ chối",
    icon: <CloseCircleFilled />,
  },
  revoked: {
    dot: "text-slate-400",
    pill: "bg-slate-100 text-slate-600",
    text: "Thu hồi",
    icon: <ClockCircleFilled />,
  },
};

const SectionCard = ({
  title,
  icon,
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) => (
  <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-5">
    <h3 className="mb-3 flex items-center gap-2 text-[13px] font-bold uppercase tracking-wide text-slate-500">
      <span className="text-[#ff511a]">{icon}</span>
      {title}
    </h3>
    {children}
  </section>
);

const InfoTile = ({
  label,
  value,
}: {
  label: string;
  value?: React.ReactNode;
}) => (
  <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 ring-1 ring-slate-100">
    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
      {label}
    </div>
    <div className="mt-0.5 break-words text-sm font-semibold text-slate-800">
      {value || "—"}
    </div>
  </div>
);

const ModalApproveRequest = ({
  open,
  requestApprove,
  putApprovedRequest,
  onClose,
}: ModalApproveRequestProps) => {
  const [rejectedReason, setRejectedReason] = useState("");

  const rangeValue: [dayjs.Dayjs, dayjs.Dayjs] = [
    dayjs.utc(requestApprove?.startDate).tz("Asia/Ho_Chi_Minh"),
    dayjs.utc(requestApprove?.endDate).tz("Asia/Ho_Chi_Minh"),
  ];

  const [data, setData] = useState<LeaveCount[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!open) return;
    setRejectedReason("");
    const fetchCalendarData = async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/leave/calendar", {
          credentials: "include",
        });
        const json = await res.json();
        if (res.ok) setData(json);
        else console.error(json.error);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchCalendarData();
  }, [open]);

  const dateCellRender = (value: Dayjs) => {
    const dateStr = value.format("YYYY-MM-DD");
    const found = data.find((item) => item.date === dateStr);

    const inRange =
      rangeValue &&
      value.isSameOrAfter(rangeValue[0].startOf("day")) &&
      value.isSameOrBefore(rangeValue[1].endOf("day"));

    return (
      <div
        className={`relative flex h-full items-end justify-end rounded-md p-1 ${
          inRange ? "bg-orange-200/80" : ""
        }`}
      >
        {found && (
          <div className="text-sm font-bold text-red-600">{found.count}</div>
        )}
      </div>
    );
  };

  // Ưu tiên chuỗi phê duyệt đầy đủ (approvalChain); nếu API cũ chưa trả về,
  // fallback dựng từ approversWhoApproved để không vỡ giao diện.
  const approvalChain: ApprovalChainStep[] =
    requestApprove?.approvalChain ??
    (requestApprove?.approversWhoApproved?.length
      ? [
          {
            stepId: 0,
            level: requestApprove.approversWhoApproved[0].stepLevel,
            status: "approved" as const,
            approvedAt: null,
            approvers: requestApprove.approversWhoApproved.map((a) => ({
              name: a.name,
              employeeCode: a.employeeCode,
              departmentName: a.departmentName,
              positionName: a.positionName,
              status: "approved" as const,
              approvedAt: a.approvedAt,
            })),
          },
        ]
      : []);

  const sortedChain = [...approvalChain].sort((a, b) => a.level - b.level);

  const employeeInitial = requestApprove?.employeeName?.charAt(0) ?? "?";
  const fmt = (d?: string) =>
    d ? dayjs.utc(d).tz("Asia/Ho_Chi_Minh").format("HH:mm - DD/MM/YYYY") : "—";

  const fileId = requestApprove?.handoverFileId ?? null;
  const fileUrl = fileId ? `/api/files/handoverFile/${fileId}` : null;

  return (
    <Drawer
      title={
        <span className="text-base font-bold text-slate-900 sm:text-lg">
          Chi tiết phiếu yêu cầu nghỉ phép
        </span>
      }
      width="min(640px, 100vw)"
      open={open}
      onClose={onClose}
      closable={{ "aria-label": "Close Button" }}
      styles={{
        body: { background: "#f1f5f9", padding: 12 },
        footer: { padding: "12px 16px" },
      }}
      footer={
        <div className="flex gap-3 sm:justify-end">
          <Button
            danger
            size="large"
            className="flex-1 sm:flex-none"
            onClick={() => putApprovedRequest("rejected", rejectedReason)}
          >
            Từ chối
          </Button>
          <Button
            type="primary"
            size="large"
            className="flex-[2] font-semibold sm:flex-none sm:px-8"
            onClick={() => putApprovedRequest("approved")}
          >
            Chấp nhận
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3 sm:gap-4">
        {/* ===== Người yêu cầu ===== */}
        <div className="rounded-2xl bg-gradient-to-br from-[#0f2342] to-[#16325f] p-4 text-white shadow-lg shadow-slate-900/10">
          <div className="flex items-center gap-3.5">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-white/70 bg-white/10 text-xl font-bold">
              {employeeInitial}
            </div>
            <div className="min-w-0 flex-1">
              <p className="m-0 truncate text-lg font-bold">
                {requestApprove?.employeeName || "—"}
              </p>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/75">
                <span className="inline-flex items-center gap-1.5">
                  <IdcardOutlined />
                  {requestApprove?.employeeCode || "—"}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <TeamOutlined />
                  {requestApprove?.department || "—"}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <UserOutlined />
                  {requestApprove?.position || "—"}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ===== Thông tin nghỉ phép ===== */}
        <SectionCard title="Thông tin nghỉ phép" icon={<CalendarOutlined />}>
          <div className="grid grid-cols-2 gap-2.5">
            <InfoTile
              label="Loại phép"
              value={
                LEAVE_TYPE_LABELS[requestApprove?.leaveType ?? ""] ??
                requestApprove?.leaveType
              }
            />
            <InfoTile
              label="Tổng thời gian"
              value={`${requestApprove?.totalHours ?? 0} giờ`}
            />
            <InfoTile label="Bắt đầu" value={fmt(requestApprove?.startDate)} />
            <InfoTile label="Kết thúc" value={fmt(requestApprove?.endDate)} />
          </div>
          <LeaveDaysTable days={requestApprove?.days} />

          <div className="mt-3 rounded-xl bg-slate-50 px-3.5 py-3 ring-1 ring-slate-100">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              Lý do
            </div>
            <div className="mt-0.5 whitespace-pre-wrap break-words text-sm text-slate-800">
              {requestApprove?.reason || "Không có lý do"}
            </div>
          </div>
        </SectionCard>

        {/* ===== Danh sách người duyệt ===== */}
        <SectionCard title="Danh sách người duyệt" icon={<TeamOutlined />}>
          {sortedChain.length === 0 ? (
            <p className="m-0 text-sm text-slate-400">
              Chưa có dữ liệu chuỗi phê duyệt.
            </p>
          ) : (
            <ol className="relative m-0 list-none space-y-4 border-l-2 border-slate-100 p-0 pl-5">
              {sortedChain.map((step) => {
                const sc =
                  APPROVER_STATUS_CONFIG[step.status] ??
                  APPROVER_STATUS_CONFIG.pending;
                return (
                  <li key={`${step.stepId}-${step.level}`} className="relative">
                    <span
                      className={`absolute -left-[29px] top-0 flex h-5 w-5 items-center justify-center rounded-full bg-white text-base ${sc.dot}`}
                    >
                      {sc.icon}
                    </span>
                    <p className="m-0 text-xs font-bold uppercase tracking-wide text-slate-400">
                      Cấp {step.level}
                    </p>
                    <div className="mt-1.5 flex flex-col gap-2">
                      {step.approvers.map((approver, idx) => {
                        const c =
                          APPROVER_STATUS_CONFIG[approver.status] ??
                          APPROVER_STATUS_CONFIG.pending;
                        return (
                          <div
                            key={idx}
                            className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-100"
                          >
                            <div className="min-w-0">
                              <p className="m-0 truncate text-sm font-semibold text-slate-900">
                                {approver.name || "—"}
                              </p>
                              <p className="m-0 truncate text-xs text-slate-500">
                                {[
                                  approver.positionName,
                                  approver.departmentName,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            </div>
                            <div className="flex shrink-0 flex-col items-end gap-1">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${c.pill}`}
                              >
                                {c.text}
                              </span>
                              {approver.approvedAt && (
                                <span className="text-[11px] text-slate-400">
                                  {dayjs(approver.approvedAt).format(
                                    "DD/MM/YYYY HH:mm",
                                  )}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </SectionCard>

        {/* ===== Lịch nghỉ phép đã duyệt ===== */}
        <SectionCard
          title="Lịch nghỉ phép đã duyệt"
          icon={<CalendarOutlined />}
        >
          <p className="mb-2 mt-0 text-xs text-slate-400">
            Ô cam là thời gian nghỉ của phiếu này, số đỏ là số người đã nghỉ.
          </p>
          {loading ? (
            <div className="flex justify-center py-10">
              <Spin size="large" />
            </div>
          ) : (
            <Calendar
              fullscreen={false}
              cellRender={(current, info) =>
                info.type === "date" ? dateCellRender(current) : info.originNode
              }
              className="!p-0"
            />
          )}
        </SectionCard>

        {/* ===== Biên bản bàn giao ===== */}
        <SectionCard title="Biên bản bàn giao" icon={<FileTextOutlined />}>
          {fileUrl ? (
            <div className="overflow-hidden rounded-xl ring-1 ring-slate-200">
              <div className="flex items-center justify-between gap-3 bg-slate-50 px-3.5 py-2.5">
                <span className="text-sm font-medium text-slate-700">
                  File đính kèm
                </span>
                <a href={fileUrl} target="_blank" rel="noreferrer">
                  <Button icon={<DownloadOutlined />} size="small">
                    Tải xuống
                  </Button>
                </a>
              </div>
              <iframe
                src={`/api/files/view/${fileId}`}
                className="block w-full border-0"
                style={{ height: "40vh" }}
              />
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-sm text-slate-400">
              Không có biên bản bàn giao đính kèm.
            </div>
          )}
        </SectionCard>

        {/* ===== Lý do từ chối ===== */}
        <SectionCard title="Lý do từ chối (nếu có)" icon={<FileTextOutlined />}>
          <TextArea
            rows={3}
            placeholder="Nhập lý do từ chối..."
            value={rejectedReason}
            onChange={(e) => setRejectedReason(e.target.value)}
          />
        </SectionCard>
      </div>
    </Drawer>
  );
};

export default ModalApproveRequest;

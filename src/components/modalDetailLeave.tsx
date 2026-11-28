/* eslint-disable @next/next/no-img-element */
/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { Button, DatePicker, Drawer, InputNumber, Select, message } from "antd";
import dayjs, { Dayjs } from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import { useEffect, useState } from "react";
import { StatusLeave } from "./function";
import LeaveDaysTable from "./LeaveDaysTable";
import { leaveTypesOf } from "@/lib/leave-shared";
import { useAppSelector } from "@/store/hook";
import { DownloadOutlined } from "@ant-design/icons";
import {
  Briefcase,
  Building2,
  FileText,
  History,
  IdCard,
  Paperclip,
} from "lucide-react";

// Extend plugin
dayjs.extend(utc);
dayjs.extend(timezone);

interface UpdateLeaveRequestPayload {
  id: number; // ID đơn nghỉ phép
  leaveType?: string; // loại phép mới (tùy chọn)
  startDate?: string; // ngày bắt đầu mới (ISO)
  endDate?: string; // ngày kết thúc mới (ISO)
  totalHours?: number;
}

interface ApiResponse<T> {
  message: string;
  data?: T;
}

interface ModalDetailLeaveProps {
  open: boolean;
  onClose: () => void;
  title: string;
  infoRequetLeave?: any;
}

// Bản đồ trạng thái sang tiếng Việt
const statusMap: Record<string, string> = {
  approved: "Đã duyệt",
  rejected: "Từ chối",
  pending: "Đang chờ",
  revoked: "Đã rút đơn",
};

const statusStyle: Record<string, { dot: string; pill: string }> = {
  approved: { dot: "bg-green-500", pill: "bg-green-50 text-green-700" },
  rejected: { dot: "bg-red-500", pill: "bg-red-50 text-red-600" },
  pending: { dot: "bg-orange-400", pill: "bg-orange-50 text-orange-600" },
  revoked: { dot: "bg-slate-400", pill: "bg-slate-100 text-slate-600" },
};

const leaveOptions = [
  { value: "PN", label: "PN - Phép năm" },
  { value: "NB", label: "NB - Nghỉ bù" },
  { value: "PC", label: "PC - Phép cưới" },
  { value: "Cgt", label: "CGT - Công tác" },
  { value: "PB", label: "PB - Phép bệnh" },
  { value: "TS", label: "TS - Thai sản" },
  { value: "PR", label: "PR - Phép riêng" },
  { value: "PT", label: "PT - Phép tang" },
];

const Section = ({
  icon,
  title,
  children,
}: {
  icon?: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) => (
  <section className="mt-6">
    <h4 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-slate-500">
      {icon}
      {title}
    </h4>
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
      {value || "-"}
    </div>
  </div>
);

const EditField = ({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) => (
  <div>
    <label className="mb-1.5 block text-[13px] font-semibold text-slate-700">
      {label}
    </label>
    {children}
  </div>
);

const ModalDetailLeave = ({
  onClose,
  open,
  title,
  infoRequetLeave,
}: ModalDetailLeaveProps) => {
  const { employeeCode } = useAppSelector((state) => state.user);
  const [leaveType, setLeaveType] = useState<string>(
    infoRequetLeave?.leaveType || "PN",
  );
  const [startDate, setStartDate] = useState<Dayjs | null>(
    infoRequetLeave
      ? dayjs.utc(infoRequetLeave.startDate).tz("Asia/Ho_Chi_Minh")
      : null,
  );
  const [endDate, setEndDate] = useState<Dayjs | null>(
    infoRequetLeave
      ? dayjs.utc(infoRequetLeave.endDate).tz("Asia/Ho_Chi_Minh")
      : null,
  );
  const [createdAt, setcreatedAt] = useState<Dayjs | null>();
  const [loading, setLoading] = useState(false);
  const [totalHours, setTotalHours] = useState<number>(
    infoRequetLeave?.totalHours || 0,
  );

  const [original, rejectPart] = (infoRequetLeave?.reason || "").split("---");

  useEffect(() => {
    if (infoRequetLeave) {
      setLeaveType(infoRequetLeave.leaveType || "PN");
      setStartDate(dayjs.utc(infoRequetLeave.startDate).tz("Asia/Ho_Chi_Minh"));
      setEndDate(dayjs.utc(infoRequetLeave.endDate).tz("Asia/Ho_Chi_Minh"));
      setTotalHours(infoRequetLeave.totalHours || 0);
      setcreatedAt(dayjs(infoRequetLeave.createdAt).tz("Asia/Ho_Chi_Minh"));
    }
  }, [infoRequetLeave]);

  // API cập nhật đơn (ADMIN)
  async function updateLeaveRequest(payload: UpdateLeaveRequestPayload) {
    try {
      setLoading(true);
      const response = await fetch("/api/leave/all-requests", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result: ApiResponse<any> = await response.json();
      if (!response.ok) throw new Error(result.message || "Cập nhật thất bại");
      message.success(result.message);
      onClose();
    } catch (error: any) {
      message.error(error.message || "Cập nhật thất bại");
      console.error("Lỗi khi cập nhật:", error.message);
    } finally {
      setLoading(false);
    }
  }

  const handleUpdate = () => {
    if (!infoRequetLeave) return;
    if (startDate && endDate && startDate.isAfter(endDate)) {
      message.error("Ngày bắt đầu không được lớn hơn ngày kết thúc");
      return;
    }
    updateLeaveRequest({
      id: infoRequetLeave.id,
      leaveType,
      startDate: startDate?.toISOString(),
      endDate: endDate?.toISOString(),
      totalHours: totalHours,
    });
  };

  // --- API rút đơn ---
  async function handleRevoke() {
    if (!infoRequetLeave) return;
    try {
      setLoading(true);
      const response = await fetch("/api/leave/my-requests/", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leaveRequestId: infoRequetLeave.id }),
      });
      const result: ApiResponse<any> = await response.json();
      if (!response.ok) throw new Error(result.message || "Rút đơn thất bại");
      message.success(result.message);
      onClose();
    } catch (error: any) {
      message.error(error.message || "Rút đơn thất bại");
      console.error("Lỗi khi rút đơn:", error.message);
    } finally {
      setLoading(false);
    }
  }

  // --- API xóa đơn ---
  async function handleDelete() {
    if (!infoRequetLeave) return;
    try {
      setLoading(true);
      const response = await fetch(
        `/api/leave/all-requests?id=${infoRequetLeave.id}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
        },
      );
      const result: ApiResponse<any> = await response.json();
      if (!response.ok) throw new Error(result.message || "Xóa đơn thất bại");
      message.success(result.message);
      onClose();
    } catch (error: any) {
      message.error(error.message || "Xóa đơn thất bại");
      console.error("Lỗi khi xóa đơn:", error.message);
    } finally {
      setLoading(false);
    }
  }

  // Kiểm tra điều kiện hiển thị nút rút đơn
  const now = dayjs().tz("Asia/Ho_Chi_Minh");
  const start = infoRequetLeave
    ? dayjs.utc(infoRequetLeave.startDate).tz("Asia/Ho_Chi_Minh")
    : null;

  const isOwner = employeeCode === infoRequetLeave?.employee?.employeeCode;
  const isSpecialUser = employeeCode === "01375";
  const isEditor =
    employeeCode === "01375" ||
    employeeCode === "00898" ||
    employeeCode === "01558";

  const canRevoke =
    (isOwner || isSpecialUser) &&
    (infoRequetLeave?.status === "pending" ||
      infoRequetLeave?.status === "approved") &&
    start &&
    start.isAfter(now);

  const fmtFull = (d?: string) =>
    d ? dayjs.utc(d).tz("Asia/Ho_Chi_Minh").format("HH:mm - DD/MM/YYYY") : "-";

  // File bàn giao
  const file = infoRequetLeave?.handoverFile ?? null;
  const fileId = infoRequetLeave?.handoverFileId ?? file?.id ?? null;
  const filename = file?.filename ?? file?.name ?? `File-${fileId}`;
  const fileUrl = fileId ? `/api/files/handoverFile/${fileId}` : null;

  return (
    <Drawer
      title={
        <div className="flex w-full items-center justify-between gap-3">
          <span className="truncate text-base font-bold text-slate-900">
            {title}
          </span>
          <StatusLeave status={infoRequetLeave?.status ?? "pending"} />
        </div>
      }
      closable
      onClose={onClose}
      open={open}
      width="min(640px, 100vw)"
      styles={{
        body: { padding: "16px 16px 24px", background: "#fff" },
        footer: { padding: "12px 16px" },
      }}
      footer={
        canRevoke || isEditor ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {canRevoke && (
              <Button
                danger
                type="primary"
                size="large"
                onClick={handleRevoke}
                disabled={loading}
                className="flex-1 sm:flex-none"
              >
                {loading ? "Đang rút đơn..." : "Rút đơn"}
              </Button>
            )}
            {isEditor && (
              <>
                <Button
                  size="large"
                  danger
                  onClick={handleDelete}
                  disabled={loading}
                  className="flex-1 sm:flex-none"
                >
                  {loading ? "Đang xóa..." : "Xóa đơn"}
                </Button>
                {!infoRequetLeave?.days?.length && (
                  <Button
                    size="large"
                    type="primary"
                    onClick={handleUpdate}
                    disabled={loading}
                    className="flex-1 sm:flex-none"
                  >
                    {loading ? "Đang cập nhật..." : "Cập nhật"}
                  </Button>
                )}
              </>
            )}
          </div>
        ) : null
      }
    >
      {/* Người tạo đơn */}
      <div className="rounded-2xl bg-gradient-to-br from-[#0f2342] to-[#16325f] p-4 text-white shadow-lg shadow-slate-900/10">
        <div className="flex items-center gap-4">
          <img
            src={
              infoRequetLeave?.employee?.avatar || "/storage/avt-default.webp"
            }
            alt="avatar"
            className="h-16 w-16 shrink-0 rounded-full border-2 border-white/80 object-cover"
            onError={(e) => {
              (e.target as HTMLImageElement).src = "/storage/avt-default.webp";
            }}
          />
          <div className="min-w-0 flex-1">
            <div className="truncate text-lg font-bold">
              {infoRequetLeave?.employee?.name || "-"}
            </div>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/75">
              <span className="inline-flex items-center gap-1.5">
                <IdCard size={13} />
                {infoRequetLeave?.employee?.employeeCode || "-"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Building2 size={13} />
                {infoRequetLeave?.employee?.workInfo?.department?.name || "-"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Briefcase size={13} />
                {infoRequetLeave?.employee?.workInfo?.position?.name || "-"}
              </span>
            </div>
          </div>
        </div>
        <div className="mt-3 border-t border-white/10 pt-2.5 text-xs italic text-white/60">
          Ngày tạo: {createdAt?.format("HH:mm DD-MM-YYYY")}
        </div>
      </div>

      {/* Chi tiết đơn */}
      <Section icon={<FileText size={15} />} title="Chi tiết đơn">
        {isEditor && !infoRequetLeave?.days?.length ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <EditField label="Loại phép">
                <Select
                  size="large"
                  value={leaveType}
                  onChange={setLeaveType}
                  options={leaveOptions}
                  style={{ width: "100%" }}
                />
              </EditField>
            </div>
            <EditField label="Bắt đầu">
              <DatePicker
                size="large"
                showTime
                value={startDate}
                onChange={(val) => setStartDate(val)}
                format="DD/MM/YYYY HH:mm"
                style={{ width: "100%" }}
              />
            </EditField>
            <EditField label="Kết thúc">
              <DatePicker
                size="large"
                showTime
                value={endDate}
                onChange={(val) => setEndDate(val)}
                format="DD/MM/YYYY HH:mm"
                style={{ width: "100%" }}
              />
            </EditField>
            <EditField label="Tổng thời gian (giờ)">
              <InputNumber
                size="large"
                min={0}
                value={totalHours}
                onChange={(val) => setTotalHours(val || 0)}
                disabled={loading}
                style={{ width: "100%" }}
              />
            </EditField>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <InfoTile
              label="Loại phép"
              value={
                infoRequetLeave ? leaveTypesOf(infoRequetLeave).join(", ") : "-"
              }
            />
            <InfoTile
              label="Tổng thời gian"
              value={`${infoRequetLeave?.totalHours ?? 0} giờ`}
            />
            <InfoTile
              label="Bắt đầu"
              value={fmtFull(infoRequetLeave?.startDate)}
            />
            <InfoTile
              label="Kết thúc"
              value={fmtFull(infoRequetLeave?.endDate)}
            />
          </div>
        )}
        <LeaveDaysTable days={infoRequetLeave?.days} />

        <div className="mt-3 rounded-xl bg-slate-50 px-3.5 py-3 ring-1 ring-slate-100">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            Lý do
          </div>
          <div className="mt-0.5 whitespace-pre-wrap break-words text-sm text-slate-800">
            {original?.trim() || "-"}
          </div>
        </div>

        {rejectPart && (
          <div className="mt-3 rounded-xl bg-red-50 px-3.5 py-3 text-sm text-red-600 ring-1 ring-red-100">
            <b>Lý do từ chối:</b>{" "}
            {rejectPart.replace("Lý do từ chối:", "").trim()}
          </div>
        )}
      </Section>

      {/* Biên bản bàn giao */}
      <Section icon={<Paperclip size={15} />} title="Biên bản bàn giao">
        {fileUrl ? (
          <div className="overflow-hidden rounded-xl ring-1 ring-slate-200">
            <div className="flex items-center justify-between gap-3 bg-slate-50 px-3.5 py-2.5">
              <span className="truncate text-sm font-medium text-slate-700">
                {filename}
              </span>
              <a
                href={fileUrl}
                download={filename}
                target="_blank"
                rel="noreferrer"
              >
                <Button size="small" icon={<DownloadOutlined />}>
                  Tải xuống
                </Button>
              </a>
            </div>
            <iframe
              src={`/api/files/view/${fileId}`}
              className="block h-[45vh] w-full border-0"
            />
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-sm text-slate-400">
            Không có biên bản bàn giao đính kèm.
          </div>
        )}
      </Section>

      {/* Kết quả */}
      <Section icon={<History size={15} />} title="Kết quả phê duyệt">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 ring-1 ring-slate-100">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              Trạng thái
            </span>
            <StatusLeave status={infoRequetLeave?.status ?? "pending"} />
          </div>
          {infoRequetLeave?.approvedBy && (
            <InfoTile
              label="Người phê duyệt"
              value={infoRequetLeave.approvedBy}
            />
          )}
        </div>

        {/* Lịch sử phê duyệt */}
        {infoRequetLeave?.approvalHistory?.length > 0 && (
          <ol className="relative mt-4 space-y-4 border-l-2 border-slate-100 pl-5">
            {infoRequetLeave.approvalHistory.map((step: any) => {
              const time =
                step.approvedAt &&
                dayjs
                  .utc(step.approvedAt)
                  .tz("Asia/Ho_Chi_Minh")
                  .format("DD/MM/YYYY HH:mm");
              const st = statusStyle[step.status] ?? statusStyle.pending;
              return (
                <li key={step.approverId} className="relative">
                  <span
                    className={`absolute -left-[27px] top-1.5 h-3 w-3 rounded-full ring-4 ring-white ${st.dot}`}
                  />
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-800">
                        {step.name}{" "}
                        <span className="font-normal text-slate-400">
                          ({step.employeeCode})
                        </span>
                      </div>
                      <div className="text-xs text-slate-500">
                        Cấp {step.level}
                        {time ? ` · ${time}` : ""}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${st.pill}`}
                    >
                      {statusMap[step.status] ?? step.status}
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Section>
    </Drawer>
  );
};

export default ModalDetailLeave;

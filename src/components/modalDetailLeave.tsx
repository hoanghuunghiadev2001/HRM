/* eslint-disable @next/next/no-img-element */
/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { App, Button, Drawer } from "antd";
import dayjs, { Dayjs } from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import { useEffect, useState } from "react";
import { StatusLeave } from "./function";
import LeaveDaysTable from "./LeaveDaysTable";
import LeaveEditModal from "./LeaveEditModal";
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
  PencilLine,
} from "lucide-react";

// Extend plugin
dayjs.extend(utc);
dayjs.extend(timezone);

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

const ModalDetailLeave = ({
  onClose,
  open,
  title,
  infoRequetLeave,
}: ModalDetailLeaveProps) => {
  const { message, modal } = App.useApp();
  const { employeeCode, role } = useAppSelector((state) => state.user);
  const isAdmin = role === "ADMIN";
  const [createdAt, setcreatedAt] = useState<Dayjs | null>();
  const [loading, setLoading] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [myScope, setMyScope] = useState<{
    canEdit: boolean;
    brand: string | null;
  } | null>(null);
  const [editLogs, setEditLogs] = useState<any[]>([]);

  const [original, rejectPart] = (infoRequetLeave?.reason || "").split("---");

  useEffect(() => {
    if (infoRequetLeave) {
      setcreatedAt(dayjs(infoRequetLeave.createdAt).tz("Asia/Ho_Chi_Minh"));
    }
  }, [infoRequetLeave]);

  // Phạm vi được cập nhật phép của mình (khi danh sách không gửi sẵn canEdit)
  useEffect(() => {
    if (!open || myScope || infoRequetLeave?.canEdit !== undefined) return;
    fetch("/api/leave/edit?me=1", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setMyScope(j))
      .catch(() => {});
  }, [open, myScope, infoRequetLeave?.canEdit]);

  // Lịch sử cập nhật của đơn
  useEffect(() => {
    if (!open || !infoRequetLeave?.id) {
      setEditLogs([]);
      return;
    }
    fetch(`/api/leave/edit?id=${infoRequetLeave.id}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setEditLogs(j?.logs ?? []))
      .catch(() => setEditLogs([]));
  }, [open, infoRequetLeave?.id]);

  // --- API rút đơn ---
  async function doRevoke() {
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
    } finally {
      setLoading(false);
    }
  }
  const handleRevoke = () =>
    modal.confirm({
      title: "Rút đơn nghỉ phép?",
      content:
        infoRequetLeave?.status === "approved"
          ? "Đơn này ĐÃ ĐƯỢC DUYỆT. Rút đơn sẽ hủy ngày nghỉ và thông báo cho người duyệt (và người xin phép nếu rút hộ). Nếu đã qua ngày nghỉ, cần có chấm công các ngày đó mới rút được."
          : "Người duyệt sẽ nhận thông báo đơn đã được rút, không cần duyệt nữa.",
      okText: "Rút đơn",
      okButtonProps: { danger: true },
      cancelText: "Không",
      onOk: doRevoke,
    });

  // --- API xóa đơn (Admin) ---
  async function doDelete() {
    if (!infoRequetLeave) return;
    try {
      setLoading(true);
      const response = await fetch(
        `/api/leave/all-requests?id=${infoRequetLeave.id}`,
        { method: "DELETE" },
      );
      const result: ApiResponse<any> = await response.json();
      if (!response.ok) throw new Error(result.message || "Xóa đơn thất bại");
      message.success(result.message);
      onClose();
    } catch (error: any) {
      message.error(error.message || "Xóa đơn thất bại");
    } finally {
      setLoading(false);
    }
  }
  const handleDelete = () =>
    modal.confirm({
      title: "Xóa hẳn đơn này?",
      content:
        "Đơn sẽ bị xóa vĩnh viễn, không khôi phục được. Nếu chỉ muốn hủy đơn, hãy dùng nút Rút đơn.",
      okText: "Xóa vĩnh viễn",
      okButtonProps: { danger: true },
      cancelText: "Không",
      onOk: doDelete,
    });

  const status = infoRequetLeave?.status;
  const isOwner = employeeCode === infoRequetLeave?.employee?.employeeCode;

  // Người tạo + Admin: rút đơn đang chờ hoặc đã duyệt.
  // Nếu đã qua ngày nghỉ, server kiểm tra phải có chấm công các ngày đó mới cho rút.
  const canRevoke =
    (isOwner || isAdmin) && (status === "pending" || status === "approved");

  // Admin / người được cấp quyền cập nhật phép (đúng chi nhánh)
  const canEdit: boolean =
    infoRequetLeave?.canEdit ??
    (!!myScope?.canEdit &&
      (!myScope.brand || myScope.brand === infoRequetLeave?.employee?.brand) &&
      (status === "pending" || status === "approved"));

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
        canRevoke || canEdit || isAdmin ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {isAdmin && (
              <Button
                size="large"
                danger
                onClick={handleDelete}
                disabled={loading}
                className="flex-1 sm:flex-none"
              >
                Xóa đơn
              </Button>
            )}
            {canRevoke && (
              <Button
                danger
                type="primary"
                size="large"
                onClick={handleRevoke}
                loading={loading}
                className="flex-1 sm:flex-none"
              >
                Rút đơn
              </Button>
            )}
            {canEdit && (
              <Button
                size="large"
                type="primary"
                icon={<PencilLine size={16} />}
                onClick={() => setEditOpen(true)}
                disabled={loading}
                className="flex-1 sm:flex-none"
              >
                Cập nhật phép
              </Button>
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

      {editLogs.length > 0 && (
        <Section icon={<PencilLine size={15} />} title="Lịch sử cập nhật">
          <div className="space-y-2.5">
            {editLogs.map((l) => (
              <div
                key={l.id}
                className="rounded-xl bg-amber-50/60 px-3.5 py-3 text-sm ring-1 ring-amber-100"
              >
                <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-500">
                  <span>
                    <b className="text-slate-800">{l.by}</b> ({l.employeeCode})
                  </span>
                  <span>
                    {dayjs(l.at).tz("Asia/Ho_Chi_Minh").format("HH:mm DD/MM/YYYY")}
                  </span>
                </div>
                <div className="mt-1 text-slate-800">
                  <b>Lý do:</b> {l.note}
                </div>
                <div className="mt-1.5 grid gap-2 text-xs sm:grid-cols-2">
                  <div className="text-slate-400">
                    <div className="font-semibold uppercase tracking-wide">Trước</div>
                    {l.before.map((t: string, i: number) => (
                      <div key={i} className="line-through decoration-slate-300">
                        {t}
                      </div>
                    ))}
                  </div>
                  <div className="text-slate-700">
                    <div className="font-semibold uppercase tracking-wide text-emerald-600">
                      Sau
                    </div>
                    {l.after.map((t: string, i: number) => (
                      <div key={i}>{t}</div>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      <LeaveEditModal
        open={editOpen}
        leave={infoRequetLeave}
        onClose={() => setEditOpen(false)}
        onSaved={() => {
          setEditOpen(false);
          onClose();
        }}
      />
    </Drawer>
  );
};

export default ModalDetailLeave;

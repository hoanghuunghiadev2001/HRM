/* eslint-disable @typescript-eslint/no-unused-expressions */
/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  Avatar,
  Button,
  Form,
  Input,
  InputNumber,
  Modal,
  Progress,
  message,
} from "antd";
import { UserOutlined } from "@ant-design/icons";
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  File as FileIcon,
  FileText,
  Pencil,
  Users,
  UserPlus,
  XCircle,
  Info,
  Undo2,
} from "lucide-react";
import axios from "axios";
import dayjs from "dayjs";
import { useAppSelector } from "@/store/hook";
import { formatCurrency } from "@/components/function";
import VehicleSlotsEditor, {
  type VehicleBooking,
  type VehicleSlot,
  bookingsToSlots,
  slotsToBookings,
  toBookingMap,
  validateSlots,
} from "@/components/VehicleSlotsEditor";

/** Lượt xe của đề xuất: bảng booking mới, hoặc 1 xe kiểu cũ */
const proposalBookings = (p: any) =>
  p?.vehicleBookings?.length
    ? p.vehicleBookings
    : p?.vehicleId && p?.startAt && p?.endAt
      ? [
          {
            vehicleId: p.vehicleId,
            startAt: p.startAt,
            endAt: p.endAt,
            vehicle: p.vehicle,
          },
        ]
      : [];


// ⚠️ Các mã cố định theo nghiệp vụ hiện tại (giữ nguyên như bản cũ)
const DIRECTOR_SIGNER_ID = 18; // GĐ Dịch vụ
const GRAB_EDITOR_IDS = [201, 317, 318]; // Người được sửa thông tin GSM
const REMINDER_EMPLOYEE_CODE = "01375"; // Luôn được bấm "Nhắc duyệt"

const PRIMARY_BTN =
  "!border-none !bg-[#ff511a] !font-semibold !text-white !shadow-lg !shadow-orange-500/25 hover:!bg-[#e8460f]";

const toVietnamTime = (iso?: string) =>
  iso ? dayjs(iso).format("HH:mm DD/MM/YYYY") : "";

/* ---------- Thành phần nhỏ dùng lại ---------- */
const Section = ({
  icon,
  title,
  subtitle,
  right,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
}) => (
  <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-6">
    <div className="mb-4 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-[#ff511a]">
          {icon}
        </div>
        <div>
          <h3 className="m-0 text-base font-bold text-slate-900 sm:text-lg">
            {title}
          </h3>
          {subtitle && <p className="m-0 text-xs text-slate-500">{subtitle}</p>}
        </div>
      </div>
      {right}
    </div>
    {children}
  </div>
);

const InfoRow = ({
  label,
  value,
  full,
}: {
  label: string;
  value: React.ReactNode;
  full?: boolean;
}) => (
  <div
    className={`rounded-xl bg-slate-50 px-4 py-3 ${full ? "col-span-full" : ""}`}
  >
    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
      {label}
    </div>
    <div className="mt-0.5 whitespace-pre-wrap break-words text-sm font-medium text-slate-800">
      {value}
    </div>
  </div>
);

const StatusChip = ({ status }: { status: string }) => {
  const map: Record<
    string,
    { cls: string; text: string; icon: React.ReactNode }
  > = {
    pending_signatures: {
      cls: "bg-orange-50 text-orange-600",
      text: "Đang chờ ký",
      icon: <Clock size={13} />,
    },
    waiting_approval: {
      cls: "bg-blue-50 text-blue-600",
      text: "Đang chờ duyệt",
      icon: <Clock size={13} />,
    },
    approved: {
      cls: "bg-emerald-50 text-emerald-600",
      text: "Đã duyệt",
      icon: <CheckCircle2 size={13} />,
    },
    rejected: {
      cls: "bg-red-50 text-red-600",
      text: "Đã từ chối",
      icon: <XCircle size={13} />,
    },
    cancelled: {
      cls: "bg-slate-100 text-slate-600",
      text: "Đã rút",
      icon: <Undo2 size={13} />,
    },
  };
  const c = map[status] ?? {
    cls: "bg-slate-100 text-slate-600",
    text: status,
    icon: <AlertCircle size={13} />,
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${c.cls}`}
    >
      {c.icon}
      {c.text}
    </span>
  );
};

const PersonCard = ({
  person,
  reason,
  status,
  date,
  isCurrent,
  doneLabel = "Đã ký",
}: {
  person: any;
  reason?: string;
  status?: string;
  date?: string;
  isCurrent?: boolean;
  doneLabel?: string;
}) => {
  const tag =
    status === "approved"
      ? { text: doneLabel, cls: "bg-emerald-50 text-emerald-600" }
      : status === "pending"
        ? { text: "Đang chờ", cls: "bg-orange-50 text-orange-600" }
        : status
          ? { text: "Đã từ chối", cls: "bg-red-50 text-red-600" }
          : null;

  return (
    <div
      className={`flex items-start gap-3 rounded-xl p-3 ${
        isCurrent ? "bg-orange-50 ring-2 ring-orange-300" : "bg-slate-50"
      }`}
    >
      <Avatar size={40} src={person?.avatar} icon={<UserOutlined />} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-slate-900">
          {person?.name || "—"}
        </div>
        <div className="text-xs text-slate-500">
          {person?.employeeCode || ""}
        </div>
        {reason && (
          <div
            className={`mt-1 break-words text-xs ${
              status === "approved" ? "text-emerald-700" : "text-red-500"
            }`}
          >
            Lý do: {reason}
          </div>
        )}
        {isCurrent && (
          <div className="mt-1 text-[11px] font-semibold text-[#ff511a]">
            Đang đến lượt
          </div>
        )}
      </div>
      <div className="shrink-0 text-right">
        {tag && (
          <span
            className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${tag.cls}`}
          >
            {tag.text}
          </span>
        )}
        {date && (
          <div className="mt-1 text-[11px] text-slate-400">
            {toVietnamTime(date)}
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------- Trang chính ---------- */
export default function ProposalDetailPage() {
  const params = useParams();
  const router = useRouter();
  const proposalId = Number(params.id);
  const { id, role, employeeCode } = useAppSelector((state) => state.user);
  const isAdmin = role === "ADMIN";

  const [proposal, setProposal] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [vehicles, setVehicles] = useState<any[]>([]);

  const [rejectModalVisible, setRejectModalVisible] = useState(false);
  const [approveModalVisible, setApproveModalVisible] = useState(false);
  const [previewModalVisible, setPreviewModalVisible] = useState(false);
  const [previewFile, setPreviewFile] = useState<any>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [approveReason, setApproveReason] = useState("");
  const [currentAction, setCurrentAction] = useState<"sign" | "approve" | null>(
    null,
  );

  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editSlots, setEditSlots] = useState<VehicleSlot[]>([]);
  const [editBookingMap, setEditBookingMap] = useState<
    Record<number, VehicleBooking[]>
  >({});
  const [remindLoading, setRemindLoading] = useState(false);

  const [editGrabModalVisible, setEditGrabModalVisible] = useState(false);
  const [editGrabAmount, setEditGrabAmount] = useState<number | null>(null);
  const [editGrabKm, setEditGrabKm] = useState<number | null>(null);
  const [addSignerLoading, setAddSignerLoading] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelLoading, setCancelLoading] = useState(false);
  // Quyền rút đề xuất xe (kể cả đã duyệt) do Admin global cấp
  const [vehicleCancelScope, setVehicleCancelScope] = useState<{
    brand: string | null;
  } | null>(null);

  useEffect(() => {
    fetch("/api/proposals/vehicle-cancellers?me=1")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) =>
        setVehicleCancelScope(j?.canCancelVehicle ? { brand: j.brand ?? null } : null),
      )
      .catch(() => setVehicleCancelScope(null));
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, vRes] = await Promise.all([
        fetch(`/api/proposals?id=${proposalId}`),
        fetch(`/api/vehicles`),
      ]);
      const pJson = await pRes.json();

      if (pRes.ok) {
        setProposal(pJson);
        setEditSlots(bookingsToSlots(proposalBookings(pJson)));
        if (pJson.vehicleAmount != null) setEditGrabAmount(pJson.vehicleAmount);
        if (pJson.vehicleKm != null) setEditGrabKm(pJson.vehicleKm);
      } else {
        message.error(pJson.error || "Không thể tải đề xuất");
      }
      if (vRes.ok) setVehicles((await vRes.json()).vehicles || []);
    } catch {
      message.error("Không thể tải dữ liệu");
    } finally {
      setLoading(false);
    }
  }, [proposalId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  /* ----- Hành động ----- */
  const handleAddDirectorSigner = async () => {
    setAddSignerLoading(true);
    try {
      await axios.post(`/api/proposals/${proposalId}/add-signer`, {
        signerId: DIRECTOR_SIGNER_ID,
      });
      message.success("Đã thêm Giám đốc Dịch vụ vào danh sách ký");
      await fetchData();
    } catch (e: any) {
      message.error(e.response?.data?.error || "Không thể thêm người ký");
    } finally {
      setAddSignerLoading(false);
    }
  };

  const handleCancel = async () => {
    setCancelLoading(true);
    try {
      const res = await axios.post(`/api/proposals/${proposalId}/cancel`, {
        reason: cancelReason.trim(),
      });
      message.success(
        res.data.notified
          ? `Đã rút đề xuất, đã báo ${res.data.notified} người liên quan`
          : "Đã rút đề xuất",
      );
      setCancelOpen(false);
      setCancelReason("");
      await fetchData();
    } catch (e: any) {
      message.error(e.response?.data?.error || "Không rút được đề xuất");
    } finally {
      setCancelLoading(false);
    }
  };

  const handleRemind = async () => {
    setRemindLoading(true);
    try {
      const res = await axios.post(`/api/proposals/${proposalId}/remind`);
      if (res.data.success) {
        const names = res.data.remindedTo?.map((r: any) => r.name).join(", ");
        message.success(`Đã gửi nhắc nhở đến: ${names}`);
      } else {
        message.error(res.data.error || "Không thể gửi nhắc nhở");
      }
    } catch (e: any) {
      message.error(
        e.response?.data?.error || "Có lỗi xảy ra khi gửi nhắc nhở",
      );
    } finally {
      setRemindLoading(false);
    }
  };

  const handleUpdateGrab = async () => {
    if (editGrabAmount === null || editGrabKm === null)
      return message.error("Vui lòng nhập đầy đủ thông tin");
    setActionLoading(true);
    try {
      await axios.patch(`/api/proposals/${proposal?.id}/update`, {
        vehicleAmount: editGrabAmount,
        vehicleKm: editGrabKm,
      });
      message.success("Cập nhật thành công");
      setEditGrabModalVisible(false);
      await fetchData();
    } catch {
      message.error("Cập nhật thất bại");
    } finally {
      setActionLoading(false);
    }
  };

  // Mở hộp sửa: tải lịch xe hiện tại để báo trùng
  const openEditVehicle = async () => {
    setEditSlots(bookingsToSlots(proposalBookings(proposal)));
    setEditModalVisible(true);
    try {
      const r = await fetch("/api/report/vehicles", { cache: "no-store" });
      if (r.ok) setEditBookingMap(toBookingMap((await r.json()).proposals));
    } catch {
      /* vẫn sửa được, server sẽ kiểm tra trùng lịch */
    }
  };

  const handleUpdateProposal = async () => {
    const err = validateSlots(editSlots, vehicles, editBookingMap, proposal?.id);
    if (err) return message.error(err);
    setActionLoading(true);
    try {
      await axios.patch(`/api/proposals/${proposal?.id}/update`, {
        vehicleBookings: slotsToBookings(editSlots),
      });
      message.success("Cập nhật đề xuất thành công");
      setEditModalVisible(false);
      await fetchData();
    } catch (e: any) {
      message.error(e.response?.data?.error || "Cập nhật thất bại");
    } finally {
      setActionLoading(false);
    }
  };

  const handleApprove = async () => {
    setActionLoading(true);
    try {
      await axios.post(`/api/proposals/${proposalId}/${currentAction}`, {
        status: "approved",
        reason: approveReason,
      });
      message.success("Đồng ý thành công");
      setApproveModalVisible(false);
      setApproveReason("");
      await fetchData();
    } catch {
      message.error("Có lỗi khi xử lý");
    } finally {
      setActionLoading(false);
    }
  };

  const confirmReject = async () => {
    setActionLoading(true);
    try {
      await axios.post(`/api/proposals/${proposalId}/${currentAction}`, {
        status: "rejected",
        reason: rejectReason,
      });
      message.success("Từ chối thành công");
      setRejectModalVisible(false);
      setRejectReason("");
      await fetchData();
    } catch {
      message.error("Không thể gửi từ chối");
    } finally {
      setActionLoading(false);
    }
  };

  /* ----- Loading / không tìm thấy ----- */
  if (loading && !proposal)
    return (
      <div className="mx-auto w-full max-w-[1200px] animate-pulse space-y-4">
        <div className="h-48 rounded-2xl bg-slate-100" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="h-80 rounded-2xl bg-slate-100 lg:col-span-5" />
          <div className="h-80 rounded-2xl bg-slate-100 lg:col-span-7" />
        </div>
      </div>
    );

  if (!proposal)
    return (
      <div className="mx-auto flex w-full max-w-[1200px] flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-white py-16 text-slate-500">
        <span className="text-sm">Không tìm thấy đề xuất</span>
        <Button
          type="primary"
          className={PRIMARY_BTN}
          onClick={() => router.back()}
        >
          Quay lại
        </Button>
      </div>
    );

  /* ----- Dữ liệu dẫn xuất ----- */
  const signers: any[] = proposal.signers ?? [];
  const approvers: any[] = proposal.approvers ?? [];
  const files: any[] = proposal.files ?? [];
  const type = proposal.proposalType;
  const isGrab = type === "VEHICLE_GRAB";
  const isVehicle = type === "VEHICLE";

  const totalPeople = signers.length + approvers.length;
  const done =
    signers.filter((s) => s.status === "approved").length +
    approvers.filter((a) => a.status === "approved").length;
  const progress =
    proposal.status === "rejected" || proposal.status === "cancelled"
      ? { percent: 100, status: "exception" as const }
      : proposal.status === "approved"
        ? { percent: 100, status: "success" as const }
        : totalPeople === 0
          ? { percent: 0, status: "active" as const }
          : {
              percent: Math.max(5, Math.round((done / totalPeople) * 100)),
              status: "active" as const,
            };

  const canAct = !!(proposal.statusSign || proposal.statusApprove);
  const canGrabEdit = GRAB_EDITOR_IDS.includes(Number(id)) && isGrab;
  const canAddDirector =
    canGrabEdit && !signers.some((s) => s.signer?.id === DIRECTOR_SIGNER_ID);

  const canRemind =
    (employeeCode === REMINDER_EMPLOYEE_CODE &&
      !["approved", "rejected", "cancelled"].includes(proposal.status)) ||
    ((Number(proposal.proposerId) === Number(id) || isAdmin) &&
      ["pending_signatures", "waiting_approval"].includes(proposal.status));

  // Người đề xuất / người tạo / Admin rút khi chưa duyệt xong
  const isOwnerOrAdmin =
    Number(proposal.proposerId) === Number(id) ||
    Number(proposal.createdById) === Number(id) ||
    isAdmin;
  const isOpenProposal = ["pending_signatures", "waiting_approval"].includes(
    proposal.status,
  );
  // Người được cấp quyền rút đề xuất xe: rút cả khi đã duyệt (chưa thanh toán), trong phạm vi chi nhánh
  const canCancelVehicle =
    !!vehicleCancelScope &&
    (type === "VEHICLE" || type === "VEHICLE_GRAB") &&
    (!vehicleCancelScope.brand ||
      vehicleCancelScope.brand === proposal.proposer?.brand) &&
    (isOpenProposal || (proposal.status === "approved" && !proposal.paidAt));
  const canCancel = (isOwnerOrAdmin && isOpenProposal) || canCancelVehicle;
  const cancelApproved = proposal.status === "approved";
  // Rút đề xuất đã duyệt / rút hộ bằng quyền → bắt buộc lý do
  const cancelNeedReason = cancelApproved || !isOwnerOrAdmin;

  const openAction = (kind: "approve" | "reject") => {
    setCurrentAction(proposal.statusSign ? "sign" : "approve");
    kind === "approve"
      ? setApproveModalVisible(true)
      : setRejectModalVisible(true);
  };

  const ActionButtons = ({ block }: { block?: boolean }) => (
    <>
      <Button
        danger
        size="large"
        loading={actionLoading}
        onClick={() => openAction("reject")}
        className={`!rounded-xl ${block ? "flex-1" : ""}`}
      >
        Từ chối
      </Button>
      <Button
        type="primary"
        size="large"
        loading={actionLoading}
        onClick={() => openAction("approve")}
        className={`!rounded-xl ${PRIMARY_BTN} ${block ? "flex-1" : ""}`}
      >
        Đồng ý
      </Button>
    </>
  );

  const typeText = isGrab
    ? "Đặt xe dịch vụ (Grab/Taxi)"
    : isVehicle
      ? "Điều xe nội bộ"
      : "Đề xuất chung";

  return (
    <div
      className={`mx-auto w-full max-w-[1200px] ${canAct ? "pb-24 md:pb-0" : ""}`}
    >
      <button
        onClick={() => router.back()}
        className="mb-3 inline-flex items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200/70 transition hover:bg-slate-50 active:scale-[0.98]"
      >
        <ArrowLeft size={16} />
        Quay lại
      </button>

      {/* ===== Thẻ tiêu đề ===== */}
      <div className="mb-4 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70 sm:mb-6">
        <div className="relative h-16 bg-gradient-to-r from-[#0f2342] via-[#16325f] to-[#ff511a] sm:h-24">
          <div className="absolute inset-0 opacity-20 [background:radial-gradient(circle_at_20%_20%,#fff_0,transparent_40%)]" />
        </div>

        <div className="p-4 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <h2 className="m-0 break-words text-xl font-bold text-slate-900 sm:text-2xl">
                {proposal.name}
              </h2>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <StatusChip status={proposal.status} />
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                  <Calendar size={13} className="text-slate-400" />
                  {toVietnamTime(proposal.createdAt)}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                  <Info size={13} className="text-slate-400" />
                  {typeText}
                </span>
                {proposal.testDrive && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700">
                    Xe lái thử
                  </span>
                )}
              </div>
              {proposal.status === "cancelled" && (
                <div className="mt-3 rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700 ring-1 ring-slate-200">
                  <b>Đã rút</b>
                  {proposal.cancelledBy?.name
                    ? ` bởi ${proposal.cancelledBy.name}`
                    : ""}
                  {proposal.cancelledAt
                    ? ` lúc ${toVietnamTime(proposal.cancelledAt)}`
                    : ""}
                  {proposal.cancelReason && (
                    <div className="mt-0.5 text-slate-500">
                      Lý do: {proposal.cancelReason}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Tiến độ */}
            <div className="w-full lg:w-72">
              <div className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Tiến độ ký duyệt</span>
                <span>
                  {done}/{totalPeople}
                </span>
              </div>
              <Progress
                percent={progress.percent}
                status={progress.status}
                strokeColor={
                  progress.status === "active" ? "#ff511a" : undefined
                }
              />
            </div>
          </div>

          {/* Nút thao tác */}
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
            {files.length > 0 && (
              <Button
                icon={<Download size={15} />}
                className="!rounded-xl"
                onClick={() =>
                  window.open(`/api/files/${proposal.id}`, "_blank")
                }
              >
                Tải tài liệu ({files.length})
              </Button>
            )}
            {isAdmin && type !== "REGULAR" && (
              <Button
                icon={<Pencil size={15} />}
                className="!rounded-xl"
                onClick={openEditVehicle}
              >
                Chỉnh sửa
              </Button>
            )}
            {canGrabEdit && (
              <Button
                icon={<Pencil size={15} />}
                className="!rounded-xl"
                onClick={() => setEditGrabModalVisible(true)}
              >
                Chỉnh sửa GSM
              </Button>
            )}
            {canAddDirector && (
              <Button
                icon={<UserPlus size={15} />}
                loading={addSignerLoading}
                onClick={handleAddDirectorSigner}
                className="!rounded-xl !border-violet-300 !text-violet-600 hover:!border-violet-500"
              >
                Thêm GĐ DV ký
              </Button>
            )}
            {canCancel && (
              <Button
                danger
                icon={<Undo2 size={15} />}
                onClick={() => setCancelOpen(true)}
                className="!rounded-xl"
              >
                Rút đề xuất
              </Button>
            )}
            {canRemind && (
              <Button
                icon={<Bell size={15} />}
                loading={remindLoading}
                onClick={handleRemind}
                className="!rounded-xl !border-orange-300 !text-[#ff511a] hover:!border-[#ff511a]"
              >
                Nhắc duyệt
              </Button>
            )}

            {canAct && (
              <div className="ml-auto hidden gap-2 md:flex">
                <ActionButtons />
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12">
        {/* ===== Cột trái: thông tin ===== */}
        <div className="lg:col-span-5">
          <Section
            icon={<FileText size={20} />}
            title="Thông tin đề xuất"
            subtitle="Chi tiết nội dung đề xuất"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <InfoRow
                full
                label="Mô tả"
                value={proposal.description || "Không có mô tả"}
              />

              {(isGrab || isVehicle) && (
                <>
                  <InfoRow
                    full
                    label="Lộ trình"
                    value={`${proposal.pickupPlace || proposal.createdBy.brand} → ${proposal.dropoffPlace || "..."}`}
                  />
                  {isGrab ? (
                    <>
                      <InfoRow
                        label="Khách hàng"
                        value={proposal.customerName || "N/A"}
                      />
                      <InfoRow
                        label="Mã RO"
                        value={proposal.roNumber || "N/A"}
                      />
                      <InfoRow
                        label="Tiền RO"
                        value={
                          proposal.roAmount
                            ? formatCurrency(proposal.roAmount)
                            : "N/A"
                        }
                      />
                      <InfoRow
                        label="Km dự kiến"
                        value={
                          proposal.vehicleKm != null
                            ? `${proposal.vehicleKm} km`
                            : "N/A"
                        }
                      />
                      <InfoRow
                        label="Tiền dự kiến"
                        value={
                          proposal.vehicleAmount
                            ? formatCurrency(proposal.vehicleAmount)
                            : "N/A"
                        }
                      />
                      <InfoRow
                        label="% tiền thực tế so với RO"
                        value={
                          proposal.roAmount && proposal.vehicleAmount != null
                            ? `${((proposal.vehicleAmount / proposal.roAmount) * 100).toFixed(2)}%`
                            : "N/A"
                        }
                      />
                    </>
                  ) : (
                    <>
                      <InfoRow
                        label="Mục đích"
                        value={proposal.testDrive ? "Xe lái thử" : "Công việc"}
                      />
                      <div className="sm:col-span-2 lg:col-span-1 xl:col-span-2">
                        <div className="mb-1.5 text-xs font-medium text-slate-500">
                          Xe và khung giờ
                        </div>
                        {proposalBookings(proposal).length === 0 ? (
                          <div className="text-sm text-slate-500">
                            Đang chờ điều phối
                          </div>
                        ) : (
                          <div className="flex flex-col gap-2">
                            {bookingsToSlots(proposalBookings(proposal)).map(
                              (slot) => (
                                <div
                                  key={slot.key}
                                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-2.5"
                                >
                                  <div className="text-sm font-semibold text-slate-800">
                                    {toVietnamTime(slot.range![0].toISOString())}{" "}
                                    → {toVietnamTime(slot.range![1].toISOString())}
                                  </div>
                                  <div className="mt-1 flex flex-wrap gap-1">
                                    {slot.vehicleIds.map((vid) => {
                                      const v =
                                        proposalBookings(proposal).find(
                                          (b: any) => b.vehicleId === vid,
                                        )?.vehicle ||
                                        vehicles.find((x) => x.id === vid);
                                      return (
                                        <span
                                          key={vid}
                                          className="rounded-md bg-white px-2 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200"
                                        >
                                          {v
                                            ? `${v.name} (${v.plateNumber || v.code || "..."})`
                                            : `Xe #${vid}`}
                                        </span>
                                      );
                                    })}
                                  </div>
                                </div>
                              ),
                            )}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          </Section>
        </div>
        <div className="space-y-4 sm:space-y-6 lg:col-span-7">
          {type === "REGULAR" && (
            <Section
              icon={<FileText size={20} />}
              title="Tài liệu đính kèm"
              subtitle="Chạm vào biểu tượng mắt để xem PDF"
              right={
                <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                  {files.length} tệp
                </span>
              }
            >
              {files.length > 0 ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {files.map((file, index) => {
                    const isPdf = file.mimeType === "application/pdf";
                    return (
                      <div
                        key={file.id ?? index}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                              isPdf
                                ? "bg-red-50 text-red-500"
                                : "bg-slate-100 text-slate-400"
                            }`}
                          >
                            {isPdf ? (
                              <FileText size={20} />
                            ) : (
                              <FileIcon size={20} />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div
                              className="truncate text-sm font-semibold text-slate-900"
                              title={file.filename}
                            >
                              {file.filename || `Tài liệu ${index + 1}`}
                            </div>
                            <div className="text-[11px] uppercase text-slate-400">
                              {file.mimeType?.split("/")[1] || "Unknown"}
                            </div>
                          </div>
                        </div>
                        {isPdf && (
                          <Button
                            type="text"
                            icon={<Eye size={17} className="text-[#ff511a]" />}
                            onClick={() => {
                              setPreviewFile(file);
                              setPreviewModalVisible(true);
                            }}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-200 py-10 text-slate-400">
                  <FileText size={32} />
                  <span className="text-sm">Không có tệp đính kèm</span>
                </div>
              )}
            </Section>
          )}

          <Section
            icon={<Users size={20} />}
            title="Nhân sự liên quan"
            subtitle="Người đề xuất, người ký và người duyệt"
          >
            <div className="space-y-5">
              <div>
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Người đề xuất
                </div>
                <PersonCard
                  person={proposal.proposer}
                  date={proposal.createdAt}
                />
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Người ký ({signers.length})
                  </div>
                  <div className="space-y-2">
                    {signers.map((s) => (
                      <PersonCard
                        key={s.signer.id}
                        person={s.signer}
                        reason={s.reason}
                        status={s.status}
                        date={s.signedAt}
                        isCurrent={
                          String(proposal.currentStep?.userId) ===
                          String(s.signer.id)
                        }
                      />
                    ))}
                    {signers.length === 0 && (
                      <div className="text-sm text-slate-400">
                        Chưa có người ký
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Người duyệt ({approvers.length})
                  </div>
                  <div className="space-y-2">
                    {approvers.map((a) => (
                      <PersonCard
                        key={a.approver.id}
                        person={a.approver}
                        reason={a.reason}
                        status={a.status}
                        date={a.approvedAt}
                        doneLabel="Đã duyệt"
                        isCurrent={
                          String(proposal.currentStep?.userId) ===
                          String(a.approver.id)
                        }
                      />
                    ))}
                    {approvers.length === 0 && (
                      <div className="text-sm text-slate-400">
                        Chưa có người duyệt
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </Section>
        </div>
      </div>

      {/* Thanh thao tác cố định (mobile) */}
      {canAct && (
        <div className="fixed inset-x-0 bottom-0 z-40 flex gap-3 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(15,23,42,0.06)] md:hidden">
          <ActionButtons block />
        </div>
      )}

      {/* ===== Modals ===== */}
      <Modal
        open={cancelOpen}
        title={cancelApproved ? "Rút đề xuất đã duyệt?" : "Rút đề xuất?"}
        okText="Rút đề xuất"
        cancelText="Không"
        okButtonProps={{
          danger: true,
          loading: cancelLoading,
          disabled: cancelNeedReason && cancelReason.trim().length < 5,
        }}
        onOk={handleCancel}
        onCancel={() => setCancelOpen(false)}
        centered
      >
        <p className="text-sm text-slate-600">
          {cancelApproved ? (
            <>
              Đề xuất <b>đã được duyệt</b> sẽ chuyển sang <b>Đã rút</b> và{" "}
              <b>không còn hiệu lực</b>. Người đề xuất và tất cả người đã ký /
              duyệt sẽ nhận thông báo kèm lý do.
            </>
          ) : (
            <>
              Đề xuất sẽ chuyển sang <b>Đã rút</b>, không ai ký / duyệt tiếp
              được. Người đã ký / duyệt và người đang tới lượt sẽ nhận thông
              báo.
            </>
          )}
          {proposal.proposalType === "VEHICLE" &&
            " Lịch xe đã giữ sẽ được giải phóng."}
        </p>
        <Input.TextArea
          rows={3}
          maxLength={500}
          showCount
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
          status={
            cancelNeedReason && cancelReason.trim().length > 0 && cancelReason.trim().length < 5
              ? "error"
              : undefined
          }
          placeholder={
            cancelNeedReason
              ? "Lý do rút (bắt buộc, ít nhất 5 ký tự), VD: Khách hủy lịch, đổi xe khác"
              : "Lý do rút (không bắt buộc), VD: Đổi lịch, tạo đề xuất mới"
          }
          className="!mb-5"
        />
      </Modal>

      <Modal
        title={previewFile?.filename || "Xem trước tài liệu"}
        open={previewModalVisible}
        onCancel={() => {
          setPreviewModalVisible(false);
          setPreviewFile(null);
        }}
        footer={[
          previewFile && (
            <Button
              key="open"
              icon={<ExternalLink size={14} />}
              onClick={() =>
                window.open(`/api/files/view/${previewFile.id}`, "_blank")
              }
            >
              Mở tab mới
            </Button>
          ),
          <Button key="close" onClick={() => setPreviewModalVisible(false)}>
            Đóng
          </Button>,
        ]}
        width="min(1000px, calc(100vw - 16px))"
        style={{ top: 12 }}
        destroyOnClose
      >
        {previewFile && (
          <iframe
            src={`/api/files/view/${previewFile.id}`}
            title="preview"
            style={{ width: "100%", height: "72vh", border: "none" }}
          />
        )}
      </Modal>

      <Modal
        title="Nhập lý do từ chối"
        open={rejectModalVisible}
        onOk={confirmReject}
        onCancel={() => setRejectModalVisible(false)}
        okText="Xác nhận"
        cancelText="Hủy"
        okButtonProps={{ danger: true }}
        confirmLoading={actionLoading}
        centered
      >
        <Input.TextArea
          rows={4}
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          placeholder="Nhập lý do từ chối..."
        />
      </Modal>

      <Modal
        title="Nhập lý do đồng ý (nếu có)"
        open={approveModalVisible}
        onOk={handleApprove}
        onCancel={() => setApproveModalVisible(false)}
        okText="Xác nhận"
        cancelText="Hủy"
        confirmLoading={actionLoading}
        centered
      >
        <Input.TextArea
          rows={4}
          value={approveReason}
          onChange={(e) => setApproveReason(e.target.value)}
          placeholder="Nhập lý do đồng ý..."
        />
      </Modal>

      {isAdmin && (
        <Modal
          title="Chỉnh sửa xe và khung giờ"
          open={editModalVisible}
          width={640}
          onCancel={() => setEditModalVisible(false)}
          onOk={handleUpdateProposal}
          okText="Lưu"
          cancelText="Hủy"
          confirmLoading={actionLoading}
          centered
        >
          <VehicleSlotsEditor
            value={editSlots}
            onChange={setEditSlots}
            vehicles={vehicles}
            bookingMap={editBookingMap}
            excludeProposalId={proposal?.id}
            size="middle"
          />
        </Modal>
      )}

      <Modal
        title="Chỉnh sửa thông tin đặt xe GSM"
        open={editGrabModalVisible}
        onCancel={() => setEditGrabModalVisible(false)}
        onOk={handleUpdateGrab}
        okText="Lưu"
        cancelText="Hủy"
        confirmLoading={actionLoading}
        centered
      >
        <Form layout="vertical">
          <Form.Item label="Số km thực tế" required>
            <InputNumber
              size="large"
              className="!w-full"
              min={0}
              value={editGrabKm ?? undefined}
              onChange={(v) => setEditGrabKm(v)}
              addonAfter="km"
            />
          </Form.Item>
          <Form.Item label="Tiền trên app" required>
            <InputNumber
              size="large"
              className="!w-full"
              min={0}
              value={editGrabAmount ?? undefined}
              onChange={(v) => setEditGrabAmount(v)}
              formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}
              parser={(v) => v?.replace(/,/g, "") as any}
              addonAfter="₫"
            />
          </Form.Item>
          {proposal?.roAmount && editGrabAmount !== null && (
            <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">
              Tỷ lệ so với tiền RO:{" "}
              <span className="font-semibold text-[#ff511a]">
                {((editGrabAmount / proposal.roAmount) * 100).toFixed(2)}%
              </span>
            </div>
          )}
        </Form>
      </Modal>
    </div>
  );
}

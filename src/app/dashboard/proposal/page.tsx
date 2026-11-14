/* eslint-disable @next/next/no-img-element */
/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  DatePicker,
  Timeline,
  Upload,
  Button,
  Input,
  Select,
  Tag,
  message,
  Form,
  Modal,
  Empty,
  Tooltip,
  Switch,
  Alert,
  InputNumber,
} from "antd";
import {
  FileTextOutlined,
  RedoOutlined,
  SendOutlined,
  CarOutlined,
  ClockCircleTwoTone,
  EnvironmentOutlined,
  FilePdfOutlined,
  FileImageOutlined,
  DeleteOutlined,
  PaperClipOutlined,
  EyeOutlined,
  UserOutlined,
  TeamOutlined,
  InfoCircleOutlined,
  WarningOutlined,
  CloudUploadOutlined,
} from "@ant-design/icons";
import type { UploadFile, RcFile } from "antd/es/upload/interface";
import dayjs from "dayjs";
import isBetween from "dayjs/plugin/isBetween";
import ModalLoading from "@/components/modalLoading";
import { useAppSelector } from "@/store/hook";
import { logger } from "@/lib/logger";

const { RangePicker } = DatePicker;
const { TextArea } = Input;

dayjs.extend(isBetween);

// ─── Cấu hình người ký/duyệt theo chi nhánh ───────────────────────────────────
const BRANCH_APPROVER_CONFIG = {
  TBD: {
    signerIds: [59],
    signerIdsWithException: [59, 18],
    approverIds: [317],
  },
  TMP: {
    signerIds: [36],
    signerIdsWithException: [36, 18],
    approverIds: [318],
  },
} as const;

// ─── Ngưỡng % ngoại lệ ────────────────────────────────────────────────────────
const EXCEPTION_THRESHOLD_PERCENT = 5;

type ProposalTypeValue = "REGULAR" | "VEHICLE" | "VEHICLE_GRAB";
type GrabSubType = "PERSONAL" | "CUSTOMER";
type BrandType = "TBD" | "TMP";

// ─── Trạng thái đề xuất (khớp enum ProposalStatus trong schema) ───────────────
type BookingStatus = "pending_signatures" | "waiting_approval" | "approved";

interface VehicleBooking {
  startAt: dayjs.Dayjs;
  endAt: dayjs.Dayjs;
  status: BookingStatus;
  proposerName?: string;
}

// Nhãn hiển thị & màu sắc theo từng trạng thái đề xuất
const BOOKING_STATUS_META: Record<
  BookingStatus,
  { label: string; color: string; dotColor: string }
> = {
  approved: { label: "Đã duyệt", color: "red", dotColor: "#ff4d4f" },
  waiting_approval: {
    label: "Chờ phê duyệt",
    color: "orange",
    dotColor: "#faad14",
  },
  pending_signatures: {
    label: "Chờ ký duyệt",
    color: "gold",
    dotColor: "#fadb14",
  },
};

const TYPE_OPTIONS: {
  value: ProposalTypeValue;
  label: string;
  sub: string;
  icon: React.ReactNode;
}[] = [
  {
    value: "REGULAR",
    label: "Văn bản",
    sub: "Đa file PDF/Ảnh",
    icon: <FileTextOutlined />,
  },
  {
    value: "VEHICLE",
    label: "Sử dụng xe",
    sub: "Xe nội bộ",
    icon: <CarOutlined />,
  },
  {
    value: "VEHICLE_GRAB",
    label: "Đặt xe GSM",
    sub: "Cá nhân / Khách",
    icon: <EnvironmentOutlined />,
  },
];

/* ---------- UI helpers ---------- */
const L = ({ children }: { children: React.ReactNode }) => (
  <span className="text-[13px] font-semibold text-slate-700">{children}</span>
);

const Section = ({
  step,
  title,
  desc,
  children,
}: {
  step: number;
  title: string;
  desc?: string;
  children: React.ReactNode;
}) => (
  <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-6">
    <div className="mb-4 flex items-center gap-3">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#ff511a] text-sm font-bold text-white shadow-md shadow-orange-500/30">
        {step}
      </div>
      <div className="min-w-0">
        <h3 className="m-0 text-base font-bold text-slate-900">{title}</h3>
        {desc && <p className="m-0 text-xs text-slate-500">{desc}</p>}
      </div>
    </div>
    {children}
  </section>
);

export default function ProposalCreatorProfessional() {
  const [form] = Form.useForm();

  // ── State: File ──────────────────────────────────────────────────────────────
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [previewFiles, setPreviewFiles] = useState<
    { url: string; name: string; type: string }[]
  >([]);
  const [activeIndex, setActiveIndex] = useState<number>(0);

  // ── State: Dữ liệu hệ thống ──────────────────────────────────────────────────
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [employees, setEmployees] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [vehicleBookings, setVehicleBookings] = useState<
    Record<number, VehicleBooking[]>
  >({});
  const [managerIds, setManagerIds] = useState<number[]>([]);

  // ── State: Loại đề xuất ──────────────────────────────────────────────────────
  const [proposalType, setProposalType] =
    useState<ProposalTypeValue>("REGULAR");

  // ── State: VEHICLE ────────────────────────────────────────────────────────────
  const [selectedVehicle, setSelectedVehicle] = useState<number | null>(null);
  const [rangeTime, setRangeTime] = useState<any>(null);

  // ── State: VEHICLE_GRAB ───────────────────────────────────────────────────────
  const [grabSubType, setGrabSubType] = useState<GrabSubType>("PERSONAL");
  const [isException, setIsException] = useState(false);
  const [roPercent, setRoPercent] = useState<number | null>(null);
  const [autoException, setAutoException] = useState(false);

  const user = useAppSelector((s: any) => s.user);
  const userBrand = user?.brand as BrandType | undefined;

  const [modal, contextHolder] = Modal.useModal();

  // ── 1. FETCH DỮ LIỆU ─────────────────────────────────────────────────────────
  useEffect(() => {
    const fetchInitialData = async () => {
      setLoading(true);
      try {
        const [empResp, vehResp, schedResp, mgrResp] = await Promise.all([
          fetch("/api/employees/employeeProposal"),
          fetch("/api/vehicles"),
          fetch("/api/report/vehicles"),
          fetch("/api/profile/manager"),
        ]);

        const empJson = empResp.ok ? await empResp.json() : [];
        setEmployees(empJson || []);

        const vehJson = vehResp.ok ? await vehResp.json() : { vehicles: [] };
        setVehicles((vehJson.vehicles || []).filter((v: any) => !v.isBusy));

        const schedJson = schedResp.ok ? await schedResp.json() : {};
        const mapBookings: Record<number, VehicleBooking[]> = {};
        (schedJson.proposals || []).forEach((p: any) => {
          if (!p.vehicleId || !p.startAt || !p.endAt) return;
          if (!mapBookings[p.vehicleId]) mapBookings[p.vehicleId] = [];
          mapBookings[p.vehicleId].push({
            startAt: dayjs(p.startAt),
            endAt: dayjs(p.endAt),
            status: (p.status as BookingStatus) || "approved",
            proposerName: p.proposer?.name,
          });
        });
        setVehicleBookings(mapBookings);

        if (mgrResp.ok) {
          const mgrJson = await mgrResp.json();
          setManagerIds(mgrJson.managerIds || []);
        }
      } catch (e) {
        message.error("Lỗi kết nối server");
      } finally {
        setLoading(false);
      }
    };
    fetchInitialData();
  }, []);

  // ── 2. AUTO-FILL LUỒNG PHÊ DUYỆT ─────────────────────────────────────────────
  useEffect(() => {
    if (proposalType === "VEHICLE") {
      // Xe nội bộ: manager ký, id 6 duyệt
      form.setFieldsValue({ signers: managerIds, approvers: [6] });
      return;
    }

    if (proposalType === "VEHICLE_GRAB") {
      if (grabSubType === "PERSONAL") {
        // Cá nhân: manager ký, người thực hiện theo chi nhánh
        if (!userBrand || !BRANCH_APPROVER_CONFIG[userBrand]) {
          form.setFieldsValue({ signers: managerIds, approvers: [] });
          return;
        }
        const cfg = BRANCH_APPROVER_CONFIG[userBrand];
        form.setFieldsValue({
          signers: managerIds,
          approvers: cfg.approverIds, // 317 (TBD) hoặc 318 (TMP)
        });
        return;
      }

      // Khách hàng: lấy theo chi nhánh của user
      if (!userBrand || !BRANCH_APPROVER_CONFIG[userBrand]) {
        form.setFieldsValue({ signers: [], approvers: [] });
        return;
      }

      const cfg = BRANCH_APPROVER_CONFIG[userBrand];
      const effectiveException = isException || autoException;
      form.setFieldsValue({
        signers: effectiveException
          ? cfg.signerIdsWithException
          : cfg.signerIds,
        approvers: cfg.approverIds,
      });
      return;
    }

    // REGULAR
    form.setFieldsValue({ signers: [], approvers: [] });
  }, [
    proposalType,
    grabSubType,
    isException,
    autoException,
    managerIds,
    userBrand,
    form,
  ]);

  // ── 3. TÍNH % TIỀN TRÊN RO VÀ TỰ ĐỘNG NGOẠI LỆ ──────────────────────────────
  const handleAmountChange = useCallback(
    (value: number | null) => {
      const currentFields = form.getFieldsValue();

      const vehicleAmount = currentFields.vehicleAmount;
      const roAmount = currentFields.roAmount;

      if (
        vehicleAmount &&
        roAmount &&
        Number(roAmount) > 0 &&
        Number(vehicleAmount) > 0
      ) {
        const percent = (Number(vehicleAmount) / Number(roAmount)) * 100;
        setRoPercent(percent);

        if (percent > EXCEPTION_THRESHOLD_PERCENT && !autoException) {
          setAutoException(true);
          message.warning(
            `Số tiền xe chiếm ${percent.toFixed(1)}% giá trị RO (> ${EXCEPTION_THRESHOLD_PERCENT}%) — tự động thêm ngoại lệ.`,
          );
        } else if (percent <= EXCEPTION_THRESHOLD_PERCENT && autoException) {
          setAutoException(false);
        }
      } else {
        setRoPercent(null);
        if (autoException) setAutoException(false);
      }
    },
    [form, autoException],
  );

  // ── 4. KIỂM TRA TRÙNG LỊCH XE ────────────────────────────────────────────────
  const findOverlappingBooking = (
    start: dayjs.Dayjs,
    end: dayjs.Dayjs,
    bookings: VehicleBooking[],
  ): VehicleBooking | undefined =>
    bookings.find((b) => start.isBefore(b.endAt) && end.isAfter(b.startAt));

  const onVehicleTimeChange = (dates: any) => {
    if (!dates || !dates[0] || !dates[1]) {
      setRangeTime(null);
      return;
    }
    const [start, end] = dates;
    const currentBookings = vehicleBookings[selectedVehicle!] || [];

    const conflict = findOverlappingBooking(start, end, currentBookings);

    if (conflict) {
      const meta = BOOKING_STATUS_META[conflict.status];
      modal.error({
        title: "Trùng lịch xe!",
        content: (
          <div>
            <p>
              Khung giờ này trùng với một đề xuất{" "}
              <strong>{meta.label.toLowerCase()}</strong>
              {conflict.proposerName ? ` của ${conflict.proposerName}` : ""}.
            </p>
            <p className="text-xs text-gray-500">
              {conflict.startAt.format("DD/MM HH:mm")} -{" "}
              {conflict.endAt.format("DD/MM HH:mm")}
            </p>
            <p>Vui lòng chọn khung giờ khác.</p>
          </div>
        ),
      });
      setRangeTime(null);
    } else {
      setRangeTime(dates);
    }
  };

  // ── 5. XỬ LÝ FILE ─────────────────────────────────────────────────────────────
  const handleBeforeUpload = (file: RcFile) => {
    const isAllowed =
      file.type === "application/pdf" || file.type.startsWith("image/");
    if (!isAllowed) {
      message.error(`${file.name} không đúng định dạng PDF/Ảnh!`);
      return Upload.LIST_IGNORE;
    }
    const url = URL.createObjectURL(file as File);
    const newFileItem = {
      uid: Math.random().toString(36),
      name: file.name,
      status: "done" as const,
      originFileObj: file,
      url,
    };
    setFileList((prev) => [...prev, newFileItem]);
    setPreviewFiles((prev: any[]) => [
      ...prev,
      { url, name: file.name, type: file.type },
    ]);
    setActiveIndex(previewFiles.length);
    return false;
  };

  const removeFile = (index: number) => {
    const updatedPreviews = [...previewFiles];
    URL.revokeObjectURL(updatedPreviews[index].url);
    setFileList((prev) => prev.filter((_, i) => i !== index));
    setPreviewFiles((prev: any[]) => prev.filter((_, i) => i !== index));
    if (activeIndex >= updatedPreviews.length - 1)
      setActiveIndex(Math.max(0, updatedPreviews.length - 2));
  };

  // ── 6. SUBMIT ─────────────────────────────────────────────────────────────────
  const handleSubmit = async (values: any) => {
    if (proposalType === "REGULAR" && fileList.length === 0)
      return message.warning("Vui lòng đính kèm tài liệu!");
    if (proposalType === "VEHICLE" && !rangeTime)
      return message.warning("Vui lòng chọn thời gian sử dụng xe!");
    if (
      proposalType === "VEHICLE_GRAB" &&
      grabSubType === "CUSTOMER" &&
      !userBrand
    )
      return message.warning("Không xác định được chi nhánh của bạn!");

    // Kiểm tra lại lần cuối trước khi submit
    if (proposalType === "VEHICLE" && rangeTime && selectedVehicle) {
      const currentBookings = vehicleBookings[selectedVehicle] || [];
      const conflict = findOverlappingBooking(
        rangeTime[0],
        rangeTime[1],
        currentBookings,
      );
      if (conflict) {
        const meta = BOOKING_STATUS_META[conflict.status];
        modal.error({
          title: "Trùng lịch xe!",
          content: `Khung giờ này vừa bị trùng với một đề xuất ${meta.label.toLowerCase()}${
            conflict.proposerName ? ` của ${conflict.proposerName}` : ""
          }. Vui lòng chọn lại.`,
        });
        return;
      }
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("name", values.name);
      formData.append("description", values.description || "");
      formData.append("proposerId", String(user.id || 0));
      formData.append("signerIds", JSON.stringify(values.signers || []));
      formData.append("approverIds", JSON.stringify(values.approvers || []));
      formData.append("proposalType", proposalType);

      if (proposalType === "VEHICLE_GRAB") {
        formData.append("grabSubType", grabSubType);
        formData.append("pickupPlace", values.pickupPlace || "");
        formData.append("dropoffPlace", values.dropoffPlace || "");
        formData.append("vehicleKm", String(values.vehicleKm || 0));
        formData.append("vehicleAmount", String(values.vehicleAmount || 0));
        formData.append("roAmount", String(values.roAmount || 0));

        if (grabSubType === "CUSTOMER") {
          formData.append("customerName", values.customerName || "");
          formData.append("roNumber", values.roNumber || "");
          formData.append("roAmount", String(values.roAmount || 0));
          formData.append("roPercent", String(roPercent?.toFixed(2) || "0"));
          formData.append("isException", String(isException || autoException));
          formData.append("branch", userBrand || "");
        }
      }

      if (proposalType === "VEHICLE") {
        formData.append("vehicleId", String(selectedVehicle));
        formData.append("startAt", rangeTime[0].toISOString());
        formData.append("endAt", rangeTime[1].toISOString());
        formData.append("dropoffPlace", values.dropoffPlace || "");
      }

      if (proposalType === "REGULAR") {
        fileList.forEach(
          (file) =>
            file.originFileObj && formData.append("files", file.originFileObj),
        );
      }

      const res = await fetch("/api/proposals", {
        method: "POST",
        body: formData,
      });

      if (res.ok) {
        modal.success({ title: "Gửi đề xuất thành công!" });
        handleReset();
      } else {
        const err = await res.json();
        message.error(err.error || "Gửi thất bại");
      }
    } catch (e) {
      message.error("Lỗi kết nối");
    } finally {
      setSubmitting(false);
    }
  };

  // ── 7. RESET ──────────────────────────────────────────────────────────────────
  const handleReset = () => {
    form.resetFields();
    previewFiles.forEach((f: any) => URL.revokeObjectURL(f.url));
    setFileList([]);
    setPreviewFiles([]);
    setRangeTime(null);
    setSelectedVehicle(null);
    setProposalType("REGULAR");
    setGrabSubType("PERSONAL");
    setIsException(false);
    setAutoException(false);
    setRoPercent(null);
  };

  const changeType = (v: ProposalTypeValue) => {
    setProposalType(v);
    setGrabSubType("PERSONAL");
    setIsException(false);
    setAutoException(false);
    setRoPercent(null);
  };

  const changeGrabSub = (v: GrabSubType) => {
    setGrabSubType(v);
    setIsException(false);
    setAutoException(false);
    setRoPercent(null);
  };

  const signersWatch = Form.useWatch("signers", form) || [];
  const approversWatch = Form.useWatch("approvers", form) || [];

  const effectiveException = isException || autoException;

  const moneyFormatter = (value: any) =>
    value ? `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : "";
  const moneyParser = (value: any) =>
    value ? Number(String(value).replace(/,/g, "")) : 0;

  // ── RENDER ────────────────────────────────────────────────────────────────────
  return (
    <div className="mx-auto w-full max-w-[1600px] pb-24 md:pb-0">
      <ModalLoading isOpen={loading || submitting} />
      {contextHolder}

      {/* ============ Header ============ */}
      <div className="mb-4 flex items-center justify-between gap-4 sm:mb-6">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0f2342] to-[#16325f] text-lg text-white shadow-lg shadow-slate-900/20">
            <FileTextOutlined />
          </div>
          <div>
            <h2 className="m-0 text-xl font-bold text-slate-900 sm:text-2xl">
              Trình ký đề xuất
            </h2>
            <p className="m-0 text-sm text-slate-500">
              Toyota Bình Dương · Tạo mới và gửi phê duyệt
            </p>
          </div>
        </div>

        <div className="hidden items-center gap-2 md:flex">
          <Button
            icon={<RedoOutlined />}
            onClick={handleReset}
            size="large"
            className="rounded-xl"
          >
            Làm mới
          </Button>
          <Button
            type="primary"
            icon={<SendOutlined />}
            onClick={() => form.submit()}
            loading={submitting}
            size="large"
            className="rounded-xl px-6 font-semibold shadow-lg shadow-orange-500/25"
          >
            Gửi đề xuất
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-6">
        {/* ============ CỘT TRÁI: FORM ============ */}
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
          requiredMark={false}
          className="min-w-0 space-y-4 lg:space-y-6"
        >
          {/* ---- 1. Thông tin chung ---- */}
          <Section
            step={1}
            title="Thông tin chung"
            desc="Chọn loại hình và nhập nội dung"
          >
            <div className="mb-4">
              <div className="mb-2">
                <L>Loại hình</L>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                {TYPE_OPTIONS.map((opt) => {
                  const active = proposalType === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => changeType(opt.value)}
                      className={`flex flex-col items-center gap-1 rounded-xl border-2 px-2 py-3 text-center transition active:scale-[0.97] ${
                        active
                          ? "border-[#ff511a] bg-orange-50 text-[#ff511a] shadow-sm"
                          : "border-slate-200 bg-white text-slate-500 hover:border-slate-300"
                      }`}
                    >
                      <span className="text-xl">{opt.icon}</span>
                      <span className="text-[13px] font-semibold leading-tight">
                        {opt.label}
                      </span>
                      <span
                        className={`hidden text-[11px] leading-tight sm:block ${
                          active ? "text-orange-400" : "text-slate-400"
                        }`}
                      >
                        {opt.sub}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-4">
              <Form.Item
                name="name"
                label={<L>Tiêu đề đề xuất</L>}
                rules={[{ required: true, message: "Nhập tiêu đề" }]}
              >
                <Input
                  placeholder="Ví dụ: Đề xuất thanh toán..."
                  size="large"
                />
              </Form.Item>
              <Form.Item name="description" label={<L>Nội dung tóm tắt</L>}>
                <TextArea rows={3} placeholder="Mô tả mục đích..." />
              </Form.Item>
            </div>
          </Section>

          {/* ---- 2. Chi tiết ---- */}
          <Section
            step={2}
            title={
              proposalType === "REGULAR"
                ? "Tài liệu đính kèm"
                : proposalType === "VEHICLE"
                  ? "Thông tin sử dụng xe"
                  : "Thông tin đặt xe GSM"
            }
            desc={
              proposalType === "REGULAR"
                ? "Hỗ trợ nhiều file PDF hoặc hình ảnh"
                : proposalType === "VEHICLE"
                  ? "Chọn xe, thời gian và điểm đến"
                  : "Chọn đối tượng và nhập lộ trình"
            }
          >
            {/* REGULAR: Upload files */}
            {proposalType === "REGULAR" && (
              <div>
                <Upload.Dragger
                  multiple
                  beforeUpload={handleBeforeUpload}
                  fileList={[]}
                  style={{ borderRadius: 16, background: "#f8fafc" }}
                >
                  <div className="py-3">
                    <p className="m-0 text-3xl text-[#ff511a]">
                      <CloudUploadOutlined />
                    </p>
                    <p className="m-0 mt-1 text-sm font-semibold text-slate-700">
                      Kéo thả hoặc bấm để chọn tập tin
                    </p>
                    <p className="m-0 text-xs text-slate-400">PDF / Ảnh</p>
                  </div>
                </Upload.Dragger>

                {previewFiles.length > 0 && (
                  <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {previewFiles.map((file: any, idx: any) => (
                      <div
                        key={idx}
                        onClick={() => setActiveIndex(idx)}
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border p-2.5 transition ${
                          activeIndex === idx
                            ? "border-[#ff511a] bg-orange-50"
                            : "border-slate-200 bg-white hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-base ${
                              file.type === "application/pdf"
                                ? "bg-red-50 text-red-500"
                                : "bg-green-50 text-green-600"
                            }`}
                          >
                            {file.type === "application/pdf" ? (
                              <FilePdfOutlined />
                            ) : (
                              <FileImageOutlined />
                            )}
                          </div>
                          <span className="truncate text-xs font-medium text-slate-700">
                            {file.name}
                          </span>
                        </div>
                        <Button
                          type="text"
                          danger
                          icon={<DeleteOutlined />}
                          size="small"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeFile(idx);
                          }}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* VEHICLE: Xe nội bộ */}
            {proposalType === "VEHICLE" && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Form.Item label={<L>Chọn xe</L>} required>
                  <Select
                    placeholder="Chọn xe..."
                    value={selectedVehicle}
                    onChange={(v) => {
                      setSelectedVehicle(v);
                      setRangeTime(null);
                    }}
                    size="large"
                  >
                    {vehicles.map((v) => (
                      <Select.Option key={v.id} value={v.id}>
                        <CarOutlined className="mr-2 text-[#ff511a]" />
                        {v.plateNumber} - {v.name}
                      </Select.Option>
                    ))}
                  </Select>
                </Form.Item>
                <Form.Item label={<L>Thời gian</L>} required>
                  <RangePicker
                    showTime
                    format="DD/MM HH:mm"
                    value={rangeTime}
                    onChange={onVehicleTimeChange}
                    size="large"
                    className="w-full"
                    disabled={!selectedVehicle}
                  />
                </Form.Item>
                <div className="md:col-span-2">
                  <Form.Item name="dropoffPlace" label={<L>Điểm đến</L>}>
                    <Input
                      prefix={<EnvironmentOutlined className="text-red-500" />}
                      placeholder="Địa chỉ chi tiết..."
                      size="large"
                    />
                  </Form.Item>
                </div>
              </div>
            )}

            {/* VEHICLE_GRAB: Đặt xe GSM */}
            {proposalType === "VEHICLE_GRAB" && (
              <div>
                {/* Toggle Cá nhân / Khách hàng */}
                <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => changeGrabSub("PERSONAL")}
                    className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition ${
                      grabSubType === "PERSONAL"
                        ? "bg-white text-[#ff511a] shadow"
                        : "text-slate-500 hover:text-slate-700"
                    }`}
                  >
                    <UserOutlined />
                    Cá nhân
                  </button>
                  <button
                    type="button"
                    onClick={() => changeGrabSub("CUSTOMER")}
                    className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition ${
                      grabSubType === "CUSTOMER"
                        ? "bg-white text-[#ff511a] shadow"
                        : "text-slate-500 hover:text-slate-700"
                    }`}
                  >
                    <TeamOutlined />
                    Khách hàng
                  </button>
                </div>

                {/* Cá nhân */}
                {grabSubType === "PERSONAL" && (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <Form.Item
                      name="pickupPlace"
                      label={<L>Điểm bắt đầu</L>}
                      rules={[{ required: true, message: "Nhập điểm đón" }]}
                    >
                      <Input
                        prefix={
                          <EnvironmentOutlined className="text-blue-500" />
                        }
                        placeholder="Nhập điểm đón..."
                        size="large"
                      />
                    </Form.Item>
                    <Form.Item
                      name="dropoffPlace"
                      label={<L>Điểm kết thúc</L>}
                      rules={[{ required: true, message: "Nhập điểm đến" }]}
                    >
                      <Input
                        prefix={
                          <EnvironmentOutlined className="text-red-500" />
                        }
                        placeholder="Nhập điểm đến..."
                        size="large"
                      />
                    </Form.Item>
                    <Form.Item name="vehicleKm" label={<L>Số KM ước tính</L>}>
                      <Input
                        type="number"
                        inputMode="decimal"
                        suffix="km"
                        placeholder="0"
                        size="large"
                      />
                    </Form.Item>
                    <Form.Item
                      name="vehicleAmount"
                      label={<L>Số tiền ước tính</L>}
                    >
                      <Input
                        type="number"
                        inputMode="decimal"
                        prefix="₫"
                        placeholder="0"
                        size="large"
                      />
                    </Form.Item>
                  </div>
                )}

                {/* Khách hàng */}
                {grabSubType === "CUSTOMER" && (
                  <div>
                    {userBrand && (
                      <div className="mb-4">
                        <Tag
                          color={userBrand === "TBD" ? "blue" : "purple"}
                          className="rounded-full px-3 py-0.5 text-xs"
                        >
                          Chi nhánh: {userBrand}
                        </Tag>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <Form.Item
                        name="customerName"
                        label={<L>Tên khách hàng</L>}
                        rules={[
                          { required: true, message: "Nhập tên khách hàng" },
                        ]}
                      >
                        <Input placeholder="Tên khách..." size="large" />
                      </Form.Item>
                      <Form.Item
                        name="roNumber"
                        label={<L>Số RO (Dịch vụ)</L>}
                        rules={[
                          { required: true, message: "Nhập Số RO (Dịch vụ)" },
                        ]}
                      >
                        <Input placeholder="Nhập mã RO..." size="large" />
                      </Form.Item>

                      <Form.Item
                        name="pickupPlace"
                        label={<L>Điểm bắt đầu</L>}
                        rules={[{ required: true, message: "Nhập điểm đón" }]}
                      >
                        <Input
                          prefix={
                            <EnvironmentOutlined className="text-blue-500" />
                          }
                          placeholder="Nhập điểm đón..."
                          size="large"
                        />
                      </Form.Item>
                      <Form.Item
                        name="dropoffPlace"
                        label={<L>Điểm kết thúc</L>}
                        rules={[{ required: true, message: "Nhập điểm đến" }]}
                      >
                        <Input
                          prefix={
                            <EnvironmentOutlined className="text-red-500" />
                          }
                          placeholder="Nhập điểm đến..."
                          size="large"
                        />
                      </Form.Item>

                      <Form.Item name="vehicleKm" label={<L>Số KM ước tính</L>}>
                        <Input
                          type="number"
                          inputMode="decimal"
                          suffix="km"
                          placeholder="0"
                          size="large"
                        />
                      </Form.Item>
                      <Form.Item
                        name="vehicleAmount"
                        label={<L>Số tiền xe ước tính</L>}
                      >
                        <InputNumber
                          prefix="₫"
                          placeholder="0"
                          size="large"
                          style={{ width: "100%" }}
                          formatter={moneyFormatter}
                          parser={moneyParser}
                          onChange={handleAmountChange}
                        />
                      </Form.Item>

                      <Form.Item
                        name="roAmount"
                        label={<L>Số tiền RO</L>}
                        rules={[{ required: true, message: "Nhập Số tiền RO" }]}
                      >
                        <InputNumber
                          prefix="₫"
                          placeholder="0"
                          size="large"
                          style={{ width: "100%" }}
                          formatter={moneyFormatter}
                          parser={moneyParser}
                          onChange={handleAmountChange}
                        />
                      </Form.Item>
                      <Form.Item
                        label={
                          <span className="inline-flex items-center gap-1.5">
                            <L>% tiền xe / RO</L>
                            <Tooltip title="Tự động tính từ (Tiền xe / Tiền RO) × 100. Nếu > 5% sẽ tự động thêm ngoại lệ.">
                              <InfoCircleOutlined className="text-xs text-slate-400" />
                            </Tooltip>
                          </span>
                        }
                      >
                        <div
                          className={`flex h-10 items-center rounded-lg border px-3 text-sm font-semibold ${
                            roPercent === null
                              ? "border-slate-200 bg-slate-50 text-slate-400"
                              : roPercent > EXCEPTION_THRESHOLD_PERCENT
                                ? "border-red-200 bg-red-50 text-red-600"
                                : "border-green-200 bg-green-50 text-green-700"
                          }`}
                        >
                          {roPercent === null
                            ? "— Nhập tiền xe & tiền RO"
                            : `${roPercent.toFixed(2)}%`}
                        </div>
                      </Form.Item>
                    </div>

                    {/* Alert ngoại lệ tự động */}
                    {autoException && (
                      <Alert
                        type="warning"
                        showIcon
                        icon={<WarningOutlined />}
                        className="!mt-4 !rounded-xl"
                        message={
                          <span className="text-sm">
                            Tỷ lệ <strong>{roPercent?.toFixed(2)}%</strong> vượt
                            ngưỡng {EXCEPTION_THRESHOLD_PERCENT}% — ngoại lệ
                            được thêm tự động.
                          </span>
                        }
                      />
                    )}

                    {/* Toggle ngoại lệ thủ công */}
                    <div
                      className={`mt-4 flex items-center justify-between gap-3 rounded-xl border p-3.5 ${
                        effectiveException
                          ? "border-amber-200 bg-amber-50"
                          : "border-slate-200 bg-white"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <WarningOutlined
                          className={`text-lg ${
                            effectiveException
                              ? "text-amber-500"
                              : "text-slate-400"
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-800">
                            Ngoại lệ
                          </div>
                          <div className="text-xs text-slate-500">
                            {userBrand
                              ? `Thêm giám đốc dịch vụ (Anh Sơn Lênh) (${userBrand})`
                              : "Thêm người ký bổ sung"}
                          </div>
                        </div>
                      </div>
                      <Switch
                        checked={effectiveException}
                        onChange={(checked) => {
                          if (autoException && !checked) {
                            message.info(
                              "Ngoại lệ tự động do tỷ lệ > 5%. Giảm số tiền để tắt.",
                            );
                            return;
                          }
                          setIsException(checked);
                        }}
                        className={effectiveException ? "!bg-amber-500" : ""}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </Section>

          {/* ---- 3. Luồng phê duyệt ---- */}
          <Section
            step={3}
            title="Luồng phê duyệt"
            desc="Người kiểm duyệt và người phê duyệt / thực hiện"
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Form.Item name="signers" label={<L>Kiểm duyệt</L>} required>
                <Select
                  mode="multiple"
                  showSearch
                  placeholder="Chọn người kiểm..."
                  size="large"
                  filterOption={(input, option) =>
                    (option?.label ?? "")
                      .toLowerCase()
                      .includes(input.toLowerCase())
                  }
                  options={employees.map((e) => ({
                    value: e.id,
                    label: `${e.name} (${e.position}) `,
                  }))}
                />
              </Form.Item>
              <Form.Item
                name="approvers"
                label={
                  <L>
                    {proposalType === "VEHICLE_GRAB"
                      ? "Người thực hiện"
                      : "Phê duyệt"}
                  </L>
                }
                required
              >
                <Select
                  mode="multiple"
                  showSearch
                  placeholder="Chọn người duyệt..."
                  size="large"
                  filterOption={(input, option) =>
                    (option?.label ?? "")
                      .toLowerCase()
                      .includes(input.toLowerCase())
                  }
                  options={employees.map((e) => ({
                    value: e.id,
                    label: `${e.name}${e.position ? ` (${e.position})` : ""}`,
                  }))}
                />
              </Form.Item>
            </div>
          </Section>
        </Form>

        {/* ============ CỘT PHẢI: PREVIEW ============ */}
        <div className="min-w-0 space-y-4 lg:sticky lg:top-4 lg:self-start lg:space-y-6">
          <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70">
            <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3.5">
              <EyeOutlined className="text-[#ff511a]" />
              <span className="text-sm font-bold text-slate-900">
                {proposalType === "VEHICLE"
                  ? "Lịch xe"
                  : proposalType === "VEHICLE_GRAB"
                    ? "Tóm tắt đặt xe"
                    : "Xem trước tài liệu"}
              </span>
            </div>

            {proposalType === "REGULAR" ? (
              previewFiles.length > 0 ? (
                <div className="bg-slate-100">
                  <div className="border-b bg-white px-4 py-2">
                    <span className="block truncate text-[11px] italic text-slate-500">
                      {previewFiles[activeIndex]?.name}
                    </span>
                  </div>
                  {previewFiles[activeIndex]?.type === "application/pdf" ? (
                    <iframe
                      src={previewFiles[activeIndex].url}
                      className="h-[420px] w-full border-none md:h-[560px]"
                      title="Preview"
                    />
                  ) : (
                    <div className="flex h-[420px] w-full items-center justify-center p-4 md:h-[560px]">
                      <img
                        src={previewFiles[activeIndex]?.url}
                        alt="preview"
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-16">
                  <Empty description="Chưa có tệp đính kèm" />
                </div>
              )
            ) : proposalType === "VEHICLE" ? (
              <div className="p-4 sm:p-5">
                {/* Chú thích màu */}
                <div className="mb-4 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-slate-500">
                  {(Object.keys(BOOKING_STATUS_META) as BookingStatus[]).map(
                    (key) => (
                      <span key={key} className="flex items-center gap-1.5">
                        <span
                          className="inline-block h-2 w-2 rounded-full"
                          style={{
                            backgroundColor: BOOKING_STATUS_META[key].dotColor,
                          }}
                        />
                        {BOOKING_STATUS_META[key].label}
                      </span>
                    ),
                  )}
                </div>

                {selectedVehicle &&
                (vehicleBookings[selectedVehicle] || []).length > 0 ? (
                  <Timeline
                    mode="left"
                    items={(vehicleBookings[selectedVehicle] || []).map(
                      (b: VehicleBooking) => {
                        const meta = BOOKING_STATUS_META[b.status];
                        return {
                          color: meta.color,
                          dot: (
                            <ClockCircleTwoTone twoToneColor={meta.dotColor} />
                          ),
                          children: (
                            <div>
                              <div className="text-[11px] text-slate-400">
                                {b.startAt.format("DD/MM HH:mm")} -{" "}
                                {b.endAt.format("HH:mm")}
                              </div>
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                                {b.status === "approved"
                                  ? "Đã bận"
                                  : "Đã giữ chỗ"}
                                <Tag
                                  color={meta.color}
                                  className="!m-0 !px-1.5 !text-[10px] !leading-4"
                                >
                                  {meta.label}
                                </Tag>
                              </div>
                              {b.proposerName && (
                                <div className="text-[11px] text-slate-400">
                                  {b.proposerName}
                                </div>
                              )}
                            </div>
                          ),
                        };
                      },
                    )}
                  />
                ) : (
                  <Empty
                    description={
                      selectedVehicle ? "Xe trống lịch" : "Chọn xe để xem lịch"
                    }
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                  />
                )}
              </div>
            ) : (
              /* VEHICLE_GRAB preview */
              <div className="space-y-4 p-4 sm:p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Tag color={grabSubType === "PERSONAL" ? "blue" : "green"}>
                    {grabSubType === "PERSONAL" ? "Cá nhân" : "Khách hàng"}
                  </Tag>
                  {grabSubType === "CUSTOMER" && userBrand && (
                    <Tag color={userBrand === "TBD" ? "geekblue" : "purple"}>
                      {userBrand}
                    </Tag>
                  )}
                  {effectiveException && (
                    <Tag color="warning" icon={<WarningOutlined />}>
                      Ngoại lệ
                    </Tag>
                  )}
                </div>

                {grabSubType === "CUSTOMER" && roPercent !== null && (
                  <div
                    className={`rounded-xl p-4 text-center ${
                      roPercent > EXCEPTION_THRESHOLD_PERCENT
                        ? "border border-red-200 bg-red-50"
                        : "border border-green-200 bg-green-50"
                    }`}
                  >
                    <div
                      className={`text-3xl font-bold ${
                        roPercent > EXCEPTION_THRESHOLD_PERCENT
                          ? "text-red-600"
                          : "text-green-700"
                      }`}
                    >
                      {roPercent.toFixed(2)}%
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      Tỷ lệ tiền xe / RO
                    </div>
                  </div>
                )}

                {grabSubType === "CUSTOMER" && userBrand && (
                  <div className="space-y-2 rounded-xl bg-slate-50 p-3.5 text-xs">
                    <div className="font-semibold text-slate-600">
                      Luồng duyệt ({userBrand})
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-slate-400">Ký:</span>
                      {(effectiveException
                        ? BRANCH_APPROVER_CONFIG[userBrand]
                            .signerIdsWithException
                        : BRANCH_APPROVER_CONFIG[userBrand].signerIds
                      ).map((id) => (
                        <Tag key={id} color="blue" className="!m-0 text-xs">
                          #{id}
                        </Tag>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-slate-400">Duyệt:</span>
                      {BRANCH_APPROVER_CONFIG[userBrand].approverIds.map(
                        (id) => (
                          <Tag key={id} color="green" className="!m-0 text-xs">
                            #{id}
                          </Tag>
                        ),
                      )}
                    </div>
                  </div>
                )}

                {grabSubType === "PERSONAL" && (
                  <div className="rounded-xl bg-blue-50 p-3.5 text-xs text-blue-700">
                    Luồng duyệt giống xe nội bộ (theo manager)
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Thống kê nhanh */}
          <div className="grid grid-cols-2 gap-3 rounded-2xl bg-gradient-to-br from-[#0f2342] to-[#16325f] p-4 text-white shadow-lg shadow-slate-900/10">
            <div>
              <div className="flex items-center gap-1.5 text-xs text-white/60">
                <PaperClipOutlined /> Tệp đính kèm
              </div>
              <div className="mt-1 text-2xl font-bold">{fileList.length}</div>
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-xs text-white/60">
                <TeamOutlined /> Người ký / duyệt
              </div>
              <div className="mt-1 text-2xl font-bold">
                {signersWatch.length + approversWatch.length}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ============ Thanh hành động cố định (mobile) ============ */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t border-slate-200 bg-white/90 p-3 backdrop-blur-md md:hidden">
        <Button
          icon={<RedoOutlined />}
          onClick={handleReset}
          size="large"
          className="flex-1 rounded-xl"
        >
          Làm mới
        </Button>
        <Button
          type="primary"
          icon={<SendOutlined />}
          onClick={() => form.submit()}
          loading={submitting}
          size="large"
          className="flex-[2] rounded-xl font-semibold"
        >
          Gửi đề xuất
        </Button>
      </div>
    </div>
  );
}

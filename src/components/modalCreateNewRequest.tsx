/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import React, { useEffect, useState } from "react";
import {
  DatePicker,
  Modal,
  Select,
  Input,
  Spin,
  Upload,
  Button,
  message,
} from "antd";
import type { RcFile, UploadFile } from "antd/es/upload/interface";
import dayjs, { Dayjs } from "dayjs";
import { NumericInput } from "./function";
import { useAppSelector } from "@/store/hook";
import { CreateLeavePayload } from "@/app/dashboard/request/page";
import { CloudUploadOutlined } from "@ant-design/icons";
import { AlertCircle, Briefcase, Building2, IdCard, User } from "lucide-react";

const { RangePicker } = DatePicker;
const { TextArea } = Input;

interface EmployeeOption {
  label: string;
  value: string | number; // employeeId
}

interface ModalCreateNewRequestProps {
  open: boolean;
  onClose: () => void;
  createRequestLeave: (data: CreateLeavePayload) => void;
}

const leaveOptions = [
  { value: "PN", label: "PN - Phép năm" },
  { value: "NB", label: "NB - Nghỉ bù" },
  { value: "PC", label: "PC - Phép cưới" },
  { value: "Cgt", label: "CGT - Công tác" },
  { value: "PB", label: "PB - Phép bệnh" },
  { value: "TS", label: "TS - Thai sản" },
  { value: "PR", label: "PR - Phép riêng" },
  { value: "PT", label: "PT - Phép Tang" },
];

const Field = ({
  label,
  required,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
}) => (
  <div>
    <label className="mb-1.5 block text-[13px] font-semibold text-slate-700">
      {label}
      {required && <span className="ml-0.5 text-red-500">*</span>}
    </label>
    {children}
    {hint && <p className="mt-1.5 text-xs text-slate-400">{hint}</p>}
  </div>
);

const InfoItem = ({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value?: React.ReactNode;
}) => (
  <div className="flex min-w-0 items-center gap-2.5">
    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-slate-400 shadow-sm">
      {icon}
    </div>
    <div className="min-w-0 leading-tight">
      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
        {label}
      </div>
      <div className="truncate text-[13px] font-semibold text-slate-800">
        {value || "-"}
      </div>
    </div>
  </div>
);

const ModalCreateNewRequest: React.FC<ModalCreateNewRequestProps> = ({
  open,
  onClose,
  createRequestLeave,
}) => {
  const { name, id, employeeCode, department, position } = useAppSelector(
    (state) => state.user,
  );

  const [leaveType, setLeaveType] = useState<string>("PN");
  const [totalHours, setTotalHours] = useState<string>("");
  const [reason, setReason] = useState<string>("");
  const [timeRange, setTimeRange] = useState<[Dayjs, Dayjs] | null>(null);
  const [selectedApprovers, setSelectedApprovers] = useState<number[]>([]);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [approversList, setApproversList] = useState<EmployeeOption[]>([]);
  const [loadingApprovers, setLoadingApprovers] = useState<boolean>(false);

  // File upload state (chỉ 1 file)
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  // Load danh sách người duyệt từ backend
  const fetchApprovers = async () => {
    try {
      setLoadingApprovers(true);
      const res = await fetch("/api/employees/employeeProposal");
      const data = await res.json();
      if (res.ok) {
        const options = data.map((emp: any) => ({
          label: `${emp.name} (${emp.position ?? "Chưa có chức vụ"})`,
          value: emp.id,
        }));
        setApproversList(options);
      } else {
        console.error("Error fetching approvers:", data.error);
      }
    } catch (error) {
      console.error("Error fetching approvers:", error);
    } finally {
      setLoadingApprovers(false);
    }
  };

  useEffect(() => {
    if (open) {
      setLeaveType("PN");
      setTotalHours("");
      setReason("");
      setTimeRange(null);
      setSelectedApprovers([]);
      setErrorMsg("");
      setFileList([]);
      setSelectedFile(null);
      fetchApprovers();
    }
  }, [open]);

  // Validate và chặn trước upload
  const beforeUpload = (file: RcFile) => {
    const isLt10M = file.size / 1024 / 1024 < 10;
    if (!isLt10M) {
      message.error("File phải nhỏ hơn 10MB!");
      return Upload.LIST_IGNORE;
    }
    return false;
  };

  const handleUploadChange = ({
    fileList: newList,
  }: {
    fileList: UploadFile[];
  }) => {
    // giữ 1 file cuối cùng
    const last = newList.slice(-1);
    setFileList(last);
    const origin = last[0]?.originFileObj as File | undefined;
    setSelectedFile(origin ?? null);
  };

  const handleRemove = () => {
    setFileList([]);
    setSelectedFile(null);
  };

  const handleOk = () => {
    setErrorMsg("");
    if (
      !leaveType ||
      !totalHours ||
      !timeRange ||
      selectedApprovers.length === 0
    ) {
      setErrorMsg("Vui lòng điền đầy đủ thông tin và chọn người duyệt.");
      return;
    }

    const payload: CreateLeavePayload = {
      employeeId: Number(id),
      leaveType,
      startDateTime: timeRange[0].toISOString(),
      endDateTime: timeRange[1].toISOString(),
      reason,
      totalHours,
      approverIds: selectedApprovers,
      handoverFile: selectedFile ?? undefined,
    };

    createRequestLeave(payload);
  };

  return (
    <Modal
      title={
        <div className="pr-6">
          <p className="m-0 text-lg font-bold text-slate-900 sm:text-xl">
            Tạo phiếu yêu cầu
          </p>
          <p className="m-0 mt-0.5 text-xs font-normal text-slate-500">
            Điền thông tin đơn xin phép và chọn người duyệt
          </p>
        </div>
      }
      open={open}
      onCancel={onClose}
      centered
      width={620}
      style={{ maxWidth: "calc(100vw - 20px)" }}
      styles={{
        body: { maxHeight: "68vh", overflowY: "auto", padding: "4px 2px" },
      }}
      footer={
        <div className="flex gap-2 sm:justify-end">
          <Button
            size="large"
            className="flex-1 sm:flex-none"
            onClick={onClose}
          >
            Hủy
          </Button>
          <Button
            size="large"
            type="primary"
            className="flex-1 font-semibold sm:flex-none"
            onClick={handleOk}
          >
            Tạo mới
          </Button>
        </div>
      }
    >
      <div className="space-y-5 pt-3">
        {/* Thông tin người tạo */}
        <div className="grid grid-cols-1 gap-3 rounded-2xl bg-slate-50 p-3.5 ring-1 ring-slate-100 min-[480px]:grid-cols-2">
          <InfoItem icon={<User size={15} />} label="Họ và tên" value={name} />
          <InfoItem
            icon={<IdCard size={15} />}
            label="MSNV"
            value={employeeCode}
          />
          <InfoItem
            icon={<Building2 size={15} />}
            label="Bộ phận"
            value={department}
          />
          <InfoItem
            icon={<Briefcase size={15} />}
            label="Chức vụ"
            value={position}
          />
        </div>

        {/* Loại phép + tổng giờ */}
        <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-3">
          <div className="min-[480px]:col-span-2">
            <Field label="Loại phép" required>
              <Select
                size="large"
                value={leaveType}
                onChange={setLeaveType}
                options={leaveOptions}
                style={{ width: "100%" }}
              />
            </Field>
          </div>
          <Field label="Tổng giờ" required>
            <NumericInput
              style={{ width: "100%", height: 40 }}
              value={totalHours}
              onChange={setTotalHours}
              placeholder="Số giờ"
            />
          </Field>
        </div>

        <Field label="Thời gian nghỉ" required>
          <RangePicker
            size="large"
            value={timeRange || undefined}
            showTime={{
              format: "HH:mm",
              defaultValue: [dayjs("08:00", "HH:mm"), dayjs("17:00", "HH:mm")],
            }}
            onChange={(dates) => {
              if (dates && dates[0] && dates[1])
                setTimeRange([dates[0], dates[1]]);
              else setTimeRange(null);
            }}
            format="DD/MM/YYYY HH:mm"
            style={{ width: "100%" }}
          />
        </Field>

        <Field
          label="Người duyệt"
          required
          hint="Chọn theo thứ tự cấp duyệt (người chọn đầu tiên duyệt trước)."
        >
          {loadingApprovers ? (
            <div className="py-2">
              <Spin />
            </div>
          ) : (
            <Select
              size="large"
              mode="multiple"
              showSearch
              optionFilterProp="label"
              value={selectedApprovers}
              onChange={(vals) =>
                setSelectedApprovers(vals.map((v: any) => Number(v)))
              }
              options={approversList}
              placeholder="Chọn người duyệt"
              style={{ width: "100%" }}
            />
          )}
        </Field>

        <Field label="Lý do">
          <TextArea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Nhập lý do nghỉ"
          />
        </Field>

        <Field
          label="Biên bản bàn giao (tùy chọn)"
          hint="Định dạng PDF, tối đa 10MB."
        >
          <Upload.Dragger
            beforeUpload={beforeUpload}
            onChange={handleUploadChange}
            fileList={fileList}
            onRemove={handleRemove}
            maxCount={1}
            accept=".pdf"
            multiple={false}
            showUploadList={{ showRemoveIcon: true }}
            action={undefined}
            style={{ padding: "6px 0" }}
          >
            <p className="m-0 text-2xl text-[#ff511a]">
              <CloudUploadOutlined />
            </p>
            <p className="m-0 mt-1 text-sm font-medium text-slate-700">
              Bấm để chọn file PDF
            </p>
          </Upload.Dragger>
        </Field>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl bg-red-50 px-3.5 py-3 text-sm text-red-600 ring-1 ring-red-100">
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>
    </Modal>
  );
};

export default ModalCreateNewRequest;

/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import React, { useEffect, useMemo, useState } from "react";
import {
  DatePicker,
  Modal,
  Select,
  Input,
  Spin,
  Upload,
  Button,
  TimePicker,
  Checkbox,
  message,
} from "antd";
import type { RcFile, UploadFile } from "antd/es/upload/interface";
import dayjs, { Dayjs } from "dayjs";
import { useAppSelector } from "@/store/hook";
import { CreateLeavePayload } from "@/app/dashboard/request/page";
import { CloudUploadOutlined } from "@ant-design/icons";
import {
  AlertCircle,
  Briefcase,
  Building2,
  CalendarCheck,
  IdCard,
  Plus,
  Trash2,
  User,
} from "lucide-react";
import {
  ANNUAL_LEAVE_TYPE,
  LEAVE_LABEL,
  LEAVE_OPTIONS,
  LeaveDayInput,
  LeaveSummary,
  expandPeriod,
  hoursToDays,
  roundDays,
  toMinutes,
  workHoursBetween,
  workingDaysBetween,
} from "@/lib/leave-shared";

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

interface PeriodRow {
  id: number;
  from: Dayjs | null;
  to: Dayjs | null;
  startTime: string; // HH:mm — giờ bắt đầu ngày đầu
  endTime: string; // HH:mm — giờ kết thúc ngày cuối
  leaveType: string;
  includeSunday: boolean; // được phân công làm Chủ nhật → tính cả CN
}

const DATE_FMT = "DD/MM/YYYY";
const KEY_FMT = "YYYY-MM-DD";

let periodSeq = 1;
const newPeriod = (leaveType = "PN"): PeriodRow => ({
  id: periodSeq++,
  from: null,
  to: null,
  startTime: "08:00",
  endTime: "17:00",
  leaveType,
  includeSunday: false,
});

/** Tách khoảng thành từng ngày (bỏ CN) + tính giờ */
function expandRow(p: PeriodRow) {
  if (!p.from || !p.to) return [];
  return expandPeriod({
    from: p.from.format(KEY_FMT),
    to: p.to.format(KEY_FMT),
    startTime: p.startTime,
    endTime: p.endTime,
    leaveType: p.leaveType,
    includeSunday: p.includeSunday,
  }).map((d) => ({
    ...d,
    hours:
      toMinutes(d.startTime) < toMinutes(d.endTime)
        ? workHoursBetween(d.startTime, d.endTime)
        : 0,
  }));
}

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

const MiniLabel = ({ children }: { children: React.ReactNode }) => (
  <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
    {children}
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

  const [periods, setPeriods] = useState<PeriodRow[]>([newPeriod()]);
  const [reason, setReason] = useState<string>("");
  const [selectedApprovers, setSelectedApprovers] = useState<number[]>([]);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [approversList, setApproversList] = useState<EmployeeOption[]>([]);
  const [loadingApprovers, setLoadingApprovers] = useState<boolean>(false);
  const [balances, setBalances] = useState<Record<number, LeaveSummary>>({});

  // File upload state (chỉ 1 file)
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const fetchApprovers = async () => {
    try {
      setLoadingApprovers(true);
      const res = await fetch("/api/employees/employeeProposal");
      const data = await res.json();
      if (res.ok) {
        setApproversList(
          data.map((emp: any) => ({
            label: `${emp.name} (${emp.position ?? "Chưa có chức vụ"})`,
            value: emp.id,
          })),
        );
      } else {
        console.error("Error fetching approvers:", data.error);
      }
    } catch (error) {
      console.error("Error fetching approvers:", error);
    } finally {
      setLoadingApprovers(false);
    }
  };

  const fetchBalance = async (year: number) => {
    try {
      const res = await fetch(`/api/leave/balance?year=${year}`);
      if (!res.ok) return;
      const data: LeaveSummary = await res.json();
      setBalances((prev) => ({ ...prev, [year]: data }));
    } catch (error) {
      console.error("Error fetching leave balance:", error);
    }
  };

  useEffect(() => {
    if (open) {
      setPeriods([newPeriod()]);
      setReason("");
      setSelectedApprovers([]);
      setErrorMsg("");
      setFileList([]);
      setSelectedFile(null);
      setBalances({});
      fetchApprovers();
      fetchBalance(dayjs().year());
    }
  }, [open]);

  const updatePeriod = (pid: number, patch: Partial<PeriodRow>) =>
    setPeriods((prev) =>
      prev.map((p) => {
        if (p.id !== pid) return p;
        const next = { ...p, ...patch };
        // chọn "từ ngày" sau "đến ngày" → kéo "đến ngày" theo
        if (next.from && next.to && next.to.isBefore(next.from, "day"))
          next.to = next.from;
        if (patch.from && !p.to) next.to = patch.from;
        return next;
      }),
    );

  const addPeriod = () =>
    setPeriods((prev) => [
      ...prev,
      newPeriod(prev[prev.length - 1]?.leaveType || "PN"),
    ]);

  const removePeriod = (pid: number) =>
    setPeriods((prev) =>
      prev.length > 1 ? prev.filter((p) => p.id !== pid) : [newPeriod()],
    );

  // Tách tất cả khoảng thành từng ngày để gửi + kiểm tra
  const expanded = useMemo(
    () => periods.map((p) => ({ period: p, days: expandRow(p) })),
    [periods],
  );

  const allDays = useMemo(
    () =>
      expanded
        .flatMap((e) => e.days)
        .sort((a, b) =>
          a.date === b.date
            ? a.startTime.localeCompare(b.startTime)
            : a.date.localeCompare(b.date),
        ),
    [expanded],
  );

  const totals = useMemo(() => {
    const byType: Record<string, number> = {};
    let hours = 0;
    allDays.forEach((d) => {
      hours += d.hours;
      byType[d.leaveType] = (byType[d.leaveType] ?? 0) + d.hours;
    });
    hours = roundDays(hours);
    return { hours, days: hoursToDays(hours), byType };
  }, [allDays]);

  // Lỗi nhập liệu (chặn gửi)
  const problems = useMemo(() => {
    const issues: string[] = [];
    expanded.forEach(({ period: p, days }, idx) => {
      const label = periods.length > 1 ? `Khoảng ${idx + 1}: ` : "";
      if (!p.from || !p.to) {
        issues.push(`${label}chưa chọn ngày.`);
        return;
      }
      if (!p.leaveType) issues.push(`${label}chưa chọn loại phép.`);
      if (days.length === 0) {
        issues.push(
          `${label}chỉ toàn Chủ nhật — tick "Tính cả Chủ nhật" nếu được phân công làm Chủ nhật.`,
        );
        return;
      }
      if (
        p.from.isSame(p.to, "day") &&
        toMinutes(p.startTime) >= toMinutes(p.endTime)
      ) {
        issues.push(`${label}giờ kết thúc phải sau giờ bắt đầu.`);
        return;
      }
      if (days.some((d) => d.hours <= 0)) {
        issues.push(
          `${label}giờ bắt đầu/kết thúc nằm ngoài giờ làm (08:00–12:00, 13:00–17:00).`,
        );
      }
    });
    for (let i = 1; i < allDays.length; i++) {
      const a = allDays[i - 1];
      const b = allDays[i];
      if (a.date === b.date && toMinutes(b.startTime) < toMinutes(a.endTime)) {
        issues.push(
          `Các khoảng nghỉ bị trùng nhau ngày ${dayjs(b.date).format("DD/MM")}.`,
        );
        break;
      }
    }
    return issues;
  }, [expanded, allDays, periods.length]);

  // Phép năm: chỉ cảnh báo, không chặn
  const annualByYear = useMemo(() => {
    const r: Record<number, number> = {};
    allDays
      .filter((d) => d.leaveType === ANNUAL_LEAVE_TYPE)
      .forEach((d) => {
        const y = Number(d.date.slice(0, 4));
        r[y] = (r[y] ?? 0) + d.hours;
      });
    return Object.fromEntries(
      Object.entries(r).map(([y, h]) => [y, hoursToDays(h)]),
    ) as Record<string, number>;
  }, [allDays]);

  const years = useMemo(
    () =>
      Array.from(new Set(allDays.map((d) => Number(d.date.slice(0, 4))))).sort(
        (a, b) => a - b,
      ),
    [allDays],
  );
  useEffect(() => {
    years.forEach((y) => {
      if (!balances[y]) fetchBalance(y);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [years]);

  const annualWarnings = useMemo(() => {
    const issues: string[] = [];
    for (const [y, requested] of Object.entries(annualByYear)) {
      const b = balances[Number(y)];
      if (!b || b.annualDays === null) continue;
      if (requested > (b.available ?? 0) + 1e-9)
        issues.push(
          `Phép năm ${y} chỉ còn ${b.available} ngày, đơn này xin ${requested} ngày — sẽ bị âm phép (vẫn gửi được).`,
        );
    }
    return issues;
  }, [annualByYear, balances]);

  const beforeUpload = (file: RcFile) => {
    if (file.size / 1024 / 1024 >= 10) {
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
    const last = newList.slice(-1);
    setFileList(last);
    setSelectedFile((last[0]?.originFileObj as File | undefined) ?? null);
  };

  const handleRemove = () => {
    setFileList([]);
    setSelectedFile(null);
  };

  const handleOk = () => {
    setErrorMsg("");
    if (problems.length > 0) {
      setErrorMsg(problems.join(" "));
      return;
    }
    if (selectedApprovers.length === 0) {
      setErrorMsg("Vui lòng chọn người duyệt.");
      return;
    }
    if (allDays.length > 120) {
      setErrorMsg(
        "Một đơn tối đa 120 ngày nghỉ, vui lòng tách thành nhiều đơn.",
      );
      return;
    }

    const days: LeaveDayInput[] = allDays.map((d) => ({
      date: d.date,
      startTime: d.startTime,
      endTime: d.endTime,
      leaveType: d.leaveType,
    }));

    createRequestLeave({
      employeeId: Number(id),
      days,
      reason,
      approverIds: selectedApprovers,
      handoverFile: selectedFile ?? undefined,
    });
  };

  const currentYear = dayjs().year();
  const shownYears = years.length ? years : [currentYear];

  return (
    <Modal
      title={
        <div className="pr-6">
          <p className="m-0 text-lg font-bold text-slate-900 sm:text-xl">
            Tạo phiếu yêu cầu
          </p>
          <p className="m-0 mt-0.5 text-xs font-normal text-slate-500">
            Chọn khoảng nghỉ (mặc định bỏ qua Chủ nhật), có thể thêm nhiều khoảng
          </p>
        </div>
      }
      open={open}
      onCancel={onClose}
      centered
      width={640}
      style={{ maxWidth: "calc(100vw - 16px)" }}
      styles={{
        body: { maxHeight: "72vh", overflowY: "auto", padding: "4px 2px" },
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
        <div className="grid grid-cols-2 gap-3 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-100 sm:p-3.5">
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

        {/* Phép năm còn lại */}
        <div className="space-y-2">
          {shownYears.map((y) => {
            const b = balances[y];
            const requested = annualByYear[y] ?? 0;
            return (
              <div
                key={y}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-2xl bg-orange-50/70 px-3.5 py-2.5 ring-1 ring-orange-100"
              >
                <div className="flex items-center gap-2.5">
                  <CalendarCheck size={18} className="text-[#ff511a]" />
                  <div className="leading-tight">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-orange-700/70">
                      Phép năm {y}
                    </div>
                    {!b ? (
                      <Spin size="small" />
                    ) : b.annualDays === null ? (
                      <div className="text-sm font-medium text-slate-600">
                        Chưa được HR cấp số phép
                      </div>
                    ) : (
                      <div className="text-sm text-slate-700">
                        Còn{" "}
                        <b
                          className={`text-base ${(b.available ?? 0) < 0 ? "text-red-600" : "text-slate-900"}`}
                        >
                          {b.available}
                        </b>{" "}
                        / {b.annualDays} ngày
                      </div>
                    )}
                  </div>
                </div>
                {b && (
                  <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-600">
                    <span>Đã dùng: {b.usedAnnual}</span>
                    <span>Chờ duyệt: {b.pendingAnnual}</span>
                    {requested > 0 && b.annualDays !== null && (
                      <span className="font-semibold text-[#ff511a]">
                        Sau đơn này: {roundDays((b.available ?? 0) - requested)}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Các khoảng nghỉ */}
        <Field label="Thời gian nghỉ" required>
          <div className="space-y-3">
            {expanded.map(({ period: p, days }, idx) => {
              const hours = roundDays(days.reduce((s, d) => s + d.hours, 0));
              const sundays =
                p.from && p.to && !p.includeSunday
                  ? p.to.diff(p.from, "day") +
                    1 -
                    workingDaysBetween(
                      p.from.format(KEY_FMT),
                      p.to.format(KEY_FMT),
                    ).length
                  : 0;
              return (
                <div
                  key={p.id}
                  className="rounded-2xl bg-white p-3 ring-1 ring-slate-200 sm:p-3.5"
                >
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Khoảng {idx + 1}
                    </span>
                    <Button
                      size="small"
                      type="text"
                      danger
                      icon={<Trash2 size={14} />}
                      onClick={() => removePeriod(p.id)}
                    >
                      <span className="hidden min-[400px]:inline">Xóa</span>
                    </Button>
                  </div>

                  <div className="grid grid-cols-[1fr_auto] gap-x-2 gap-y-2.5 sm:gap-x-3">
                    <div className="min-w-0">
                      <MiniLabel>Từ ngày</MiniLabel>
                      <DatePicker
                        value={p.from}
                        onChange={(v) => updatePeriod(p.id, { from: v })}
                        format={DATE_FMT}
                        inputReadOnly
                        placeholder="Từ ngày"
                        style={{ width: "100%" }}
                        size="large"
                      />
                    </div>
                    <div>
                      <MiniLabel>Từ giờ</MiniLabel>
                      <TimePicker
                        value={dayjs(p.startTime, "HH:mm")}
                        onChange={(v) =>
                          v &&
                          updatePeriod(p.id, { startTime: v.format("HH:mm") })
                        }
                        format="HH:mm"
                        minuteStep={15}
                        inputReadOnly
                        allowClear={false}
                        needConfirm={false}
                        style={{ width: 96 }}
                        size="large"
                      />
                    </div>
                    <div className="min-w-0">
                      <MiniLabel>Đến ngày</MiniLabel>
                      <DatePicker
                        value={p.to}
                        onChange={(v) => updatePeriod(p.id, { to: v })}
                        disabledDate={(d) =>
                          !!p.from && d.isBefore(p.from, "day")
                        }
                        format={DATE_FMT}
                        inputReadOnly
                        placeholder="Đến ngày"
                        style={{ width: "100%" }}
                        size="large"
                      />
                    </div>
                    <div>
                      <MiniLabel>Đến giờ</MiniLabel>
                      <TimePicker
                        value={dayjs(p.endTime, "HH:mm")}
                        onChange={(v) =>
                          v &&
                          updatePeriod(p.id, { endTime: v.format("HH:mm") })
                        }
                        format="HH:mm"
                        minuteStep={15}
                        inputReadOnly
                        allowClear={false}
                        needConfirm={false}
                        style={{ width: 96 }}
                        size="large"
                      />
                    </div>
                    <div className="col-span-2 -mt-0.5">
                      <Checkbox
                        checked={p.includeSunday}
                        onChange={(e) =>
                          updatePeriod(p.id, { includeSunday: e.target.checked })
                        }
                      >
                        <span className="text-[13px] text-slate-600">
                          Tính cả Chủ nhật{" "}
                          <span className="text-slate-400">
                            (được phân công làm Chủ nhật)
                          </span>
                        </span>
                      </Checkbox>
                    </div>
                    <div className="col-span-2">
                      <MiniLabel>Loại phép</MiniLabel>
                      <Select
                        size="large"
                        value={p.leaveType || undefined}
                        placeholder="Chọn loại phép"
                        onChange={(v) => updatePeriod(p.id, { leaveType: v })}
                        options={LEAVE_OPTIONS}
                        style={{ width: "100%" }}
                      />
                    </div>
                  </div>

                  {p.from && p.to && (
                    <div className="mt-2.5 rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-600">
                      <b className="text-slate-800">
                        {hoursToDays(hours)} ngày
                      </b>{" "}
                      ({hours} giờ)
                      {sundays > 0 && (
                        <span className="text-slate-400">
                          {" "}
                          · đã bỏ {sundays} Chủ nhật
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            <Button
              block
              size="large"
              type="dashed"
              icon={<Plus size={16} />}
              onClick={addPeriod}
            >
              Thêm khoảng nghỉ
            </Button>

            {totals.hours > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-100">
                <span className="mr-1 font-semibold text-slate-800">
                  Tổng: {totals.days} ngày ({totals.hours} giờ)
                </span>
                {Object.entries(totals.byType).map(([type, h]) => (
                  <span
                    key={type}
                    className="rounded-md bg-white px-2 py-0.5 ring-1 ring-slate-200"
                  >
                    <b className="text-[#ff511a]">{type}</b> {LEAVE_LABEL[type]}
                    : {hoursToDays(h)}
                  </span>
                ))}
              </div>
            )}
          </div>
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

        {annualWarnings.length > 0 && (
          <div className="flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-700 ring-1 ring-amber-100">
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            <span>{annualWarnings.join(" ")}</span>
          </div>
        )}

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

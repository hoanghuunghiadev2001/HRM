"use client";

/* Chọn xe nội bộ: nhiều khung giờ, mỗi khung giờ chọn được nhiều xe.
 * Dùng cho form tạo đề xuất và hộp sửa của Admin. */

import { Button, DatePicker, Select } from "antd";
import {
  CarOutlined,
  DeleteOutlined,
  PlusOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";

const { RangePicker } = DatePicker;

export type BookingStatus =
  | "pending_signatures"
  | "waiting_approval"
  | "approved";

/** Lịch đã có của 1 xe (từ /api/report/vehicles) */
export interface VehicleBooking {
  startAt: dayjs.Dayjs;
  endAt: dayjs.Dayjs;
  status: BookingStatus;
  proposerName?: string;
  proposalId?: number;
}

export interface VehicleSlot {
  key: string;
  vehicleIds: number[];
  range: [dayjs.Dayjs, dayjs.Dayjs] | null;
}

export interface VehicleOption {
  id: number;
  name: string;
  plateNumber?: string | null;
  code?: string;
}

export const BOOKING_STATUS_META: Record<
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

export const newSlot = (
  vehicleIds: number[] = [],
  range: VehicleSlot["range"] = null,
): VehicleSlot => ({
  key: Math.random().toString(36).slice(2),
  vehicleIds,
  range,
});

export const vehicleLabel = (v?: VehicleOption) =>
  v ? `${v.plateNumber || v.code || ""} - ${v.name}` : "Xe";

/** Đọc lịch đã đặt từ /api/report/vehicles thành map theo xe */
export function toBookingMap(
  proposals: {
    id?: number;
    vehicleId?: number | null;
    startAt?: string | null;
    endAt?: string | null;
    status?: string;
    proposer?: { name?: string } | null;
  }[],
): Record<number, VehicleBooking[]> {
  const map: Record<number, VehicleBooking[]> = {};
  for (const p of proposals || []) {
    if (!p.vehicleId || !p.startAt || !p.endAt) continue;
    (map[p.vehicleId] ||= []).push({
      startAt: dayjs(p.startAt),
      endAt: dayjs(p.endAt),
      status: (p.status as BookingStatus) || "approved",
      proposerName: p.proposer?.name,
      proposalId: p.id,
    });
  }
  return map;
}

/** Gom bookings của chính đề xuất (để hiện lại khi Admin sửa): cùng giờ → 1 khung */
export function bookingsToSlots(
  bookings: { vehicleId: number; startAt: string; endAt: string }[],
): VehicleSlot[] {
  const groups = new Map<string, VehicleSlot>();
  for (const b of bookings) {
    const k = `${b.startAt}|${b.endAt}`;
    const g = groups.get(k);
    if (g) g.vehicleIds.push(b.vehicleId);
    else
      groups.set(k, newSlot([b.vehicleId], [dayjs(b.startAt), dayjs(b.endAt)]));
  }
  return groups.size ? [...groups.values()] : [newSlot()];
}

/** Trải các khung giờ thành danh sách lượt xe gửi lên server */
export const slotsToBookings = (slots: VehicleSlot[]) =>
  slots.flatMap((s) =>
    s.range
      ? s.vehicleIds.map((vehicleId) => ({
          vehicleId,
          startAt: s.range![0].toISOString(),
          endAt: s.range![1].toISOString(),
        }))
      : [],
  );

const overlaps = (
  a0: dayjs.Dayjs,
  a1: dayjs.Dayjs,
  b0: dayjs.Dayjs,
  b1: dayjs.Dayjs,
) => a0.isBefore(b1) && b0.isBefore(a1);

/** Lịch trùng của 1 xe với 1 khoảng giờ (bỏ qua đề xuất đang sửa) */
export function findConflict(
  vehicleId: number,
  range: [dayjs.Dayjs, dayjs.Dayjs],
  bookingMap: Record<number, VehicleBooking[]>,
  excludeProposalId?: number,
) {
  return (bookingMap[vehicleId] || []).find(
    (b) =>
      b.proposalId !== excludeProposalId &&
      overlaps(range[0], range[1], b.startAt, b.endAt),
  );
}

/** Kiểm tra toàn bộ trước khi gửi. Trả về thông báo lỗi hoặc null. */
export function validateSlots(
  slots: VehicleSlot[],
  vehicles: VehicleOption[],
  bookingMap: Record<number, VehicleBooking[]>,
  excludeProposalId?: number,
): string | null {
  const name = (id: number) => vehicleLabel(vehicles.find((v) => v.id === id));
  for (const [i, s] of slots.entries()) {
    const n = slots.length > 1 ? ` ở khung giờ ${i + 1}` : "";
    if (!s.vehicleIds.length) return `Chưa chọn xe${n}`;
    if (!s.range) return `Chưa chọn thời gian${n}`;
    if (!s.range[0].isBefore(s.range[1]))
      return `Giờ kết thúc phải sau giờ bắt đầu${n}`;
    for (const vid of s.vehicleIds) {
      const c = findConflict(vid, s.range, bookingMap, excludeProposalId);
      if (c)
        return `Xe ${name(vid)} trùng lịch${n} (${c.startAt.format("DD/MM HH:mm")} - ${c.endAt.format("DD/MM HH:mm")}${c.proposerName ? `, ${c.proposerName}` : ""})`;
    }
  }
  for (let i = 0; i < slots.length; i++)
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i];
      const b = slots[j];
      if (!a.range || !b.range) continue;
      if (!overlaps(a.range[0], a.range[1], b.range[0], b.range[1])) continue;
      const dup = a.vehicleIds.find((v) => b.vehicleIds.includes(v));
      if (dup)
        return `Xe ${name(dup)} bị chọn ở khung giờ ${i + 1} và ${j + 1} chồng giờ nhau`;
    }
  return null;
}

export default function VehicleSlotsEditor({
  value,
  onChange,
  vehicles,
  bookingMap,
  excludeProposalId,
  size = "large",
}: {
  value: VehicleSlot[];
  onChange: (slots: VehicleSlot[]) => void;
  vehicles: VehicleOption[];
  bookingMap: Record<number, VehicleBooking[]>;
  excludeProposalId?: number;
  size?: "large" | "middle";
}) {
  const patch = (key: string, p: Partial<VehicleSlot>) =>
    onChange(value.map((s) => (s.key === key ? { ...s, ...p } : s)));

  const totalTrips = value.reduce(
    (n, s) => n + (s.range ? s.vehicleIds.length : 0),
    0,
  );

  return (
    <div className="flex flex-col gap-3">
      {value.map((slot, idx) => {
        const conflicts = slot.range
          ? slot.vehicleIds
              .map((vid) => ({
                vid,
                c: findConflict(vid, slot.range!, bookingMap, excludeProposalId),
              }))
              .filter((x) => x.c)
          : [];
        return (
          <div
            key={slot.key}
            className={`rounded-xl border p-3 ${
              conflicts.length
                ? "border-red-300 bg-red-50/40"
                : "border-slate-200 bg-slate-50/60"
            }`}
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600">
                Khung giờ {idx + 1}
              </span>
              {value.length > 1 && (
                <Button
                  type="text"
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  onClick={() =>
                    onChange(value.filter((s) => s.key !== slot.key))
                  }
                >
                  Xóa
                </Button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              <RangePicker
                showTime={{ format: "HH:mm" }}
                format="DD/MM HH:mm"
                value={slot.range}
                onChange={(d) =>
                  patch(slot.key, {
                    range:
                      d && d[0] && d[1]
                        ? [d[0] as dayjs.Dayjs, d[1] as dayjs.Dayjs]
                        : null,
                  })
                }
                size={size}
                className="w-full"
                placeholder={["Bắt đầu", "Kết thúc"]}
              />
              <Select
                mode="multiple"
                allowClear
                placeholder="Chọn 1 hoặc nhiều xe"
                value={slot.vehicleIds}
                onChange={(ids: number[]) => patch(slot.key, { vehicleIds: ids })}
                size={size}
                className="w-full"
                optionFilterProp="label"
                maxTagCount="responsive"
                options={vehicles.map((v) => {
                  const busy =
                    slot.range &&
                    findConflict(v.id, slot.range, bookingMap, excludeProposalId);
                  return {
                    value: v.id,
                    label: `${vehicleLabel(v)}${busy ? " (bận)" : ""}`,
                    disabled: !!busy && !slot.vehicleIds.includes(v.id),
                  };
                })}
              />
            </div>
            {conflicts.map(({ vid, c }) => (
              <div
                key={vid}
                className="mt-2 flex items-start gap-1.5 text-xs text-red-600"
              >
                <WarningOutlined className="mt-0.5" />
                <span>
                  {vehicleLabel(vehicles.find((v) => v.id === vid))} trùng lịch{" "}
                  {c!.startAt.format("DD/MM HH:mm")} - {c!.endAt.format("DD/MM HH:mm")}
                  {c!.proposerName ? ` (${c!.proposerName})` : ""} — bỏ xe này
                  hoặc đổi giờ.
                </span>
              </div>
            ))}
          </div>
        );
      })}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          icon={<PlusOutlined />}
          onClick={() => {
            // Khung mới mặc định cùng các xe của khung trước cho nhanh
            const last = value[value.length - 1];
            onChange([...value, newSlot(last ? [...last.vehicleIds] : [])]);
          }}
        >
          Thêm khung giờ
        </Button>
        {totalTrips > 0 && (
          <span className="text-xs text-slate-500">
            <CarOutlined className="mr-1 text-[#ff511a]" />
            Tổng {totalTrips} lượt xe
          </span>
        )}
      </div>
    </div>
  );
}

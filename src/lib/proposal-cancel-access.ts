// Quyền RÚT đề xuất xe kể cả khi đã duyệt (bảng ProposalVehicleCanceller):
//  - Áp dụng cho đề xuất xe nội bộ (VEHICLE) + đặt xe GSM (VEHICLE_GRAB)
//  - Phạm vi theo chi nhánh của người đề xuất (brand null = tất cả chi nhánh)
//  - Bắt buộc nhập lý do; không rút được đề xuất đã thanh toán
// Người đề xuất / người tạo hộ / Admin vẫn rút được đề xuất CHƯA duyệt xong như trước.
import { prisma } from "@/lib/prisma";
import type { BrandType } from "../../generated/prisma";

export const VEHICLE_PROPOSAL_TYPES = ["VEHICLE", "VEHICLE_GRAB"] as const;

export const isVehicleProposal = (type?: string | null) =>
  !!type && (VEHICLE_PROPOSAL_TYPES as readonly string[]).includes(type);

/** null = không có quyền; { brand: null } = tất cả chi nhánh */
export type VehicleCancelScope = { brand: BrandType | null } | null;

export async function getVehicleCancelScope(
  userId: number,
): Promise<VehicleCancelScope> {
  const row = await prisma.proposalVehicleCanceller
    .findUnique({ where: { employeeId: userId }, select: { brand: true } })
    .catch((e) => {
      // chưa chạy proposal_vehicle_canceller.sql → coi như không có quyền
      console.error("⚠️ Không đọc được ProposalVehicleCanceller:", e);
      return null;
    });
  return row ? { brand: row.brand } : null;
}

/** Đề xuất này có nằm trong phạm vi được rút đề xuất xe không */
export function inVehicleCancelScope(
  scope: VehicleCancelScope,
  p: { proposalType?: string | null; proposerBrand?: BrandType | null },
) {
  if (!scope || !isVehicleProposal(p.proposalType)) return false;
  return !scope.brand || scope.brand === p.proposerBrand;
}

// Quyền cập nhật đơn phép cho người khác
//  - ADMIN: sửa mọi đơn
//  - Nhân viên được Admin cấp (bảng LeaveEditor): sửa đơn của mọi người
//    trong chi nhánh được cấp (brand), hoặc tất cả nếu brand = null
import { prisma } from "@/lib/prisma";
import type { BrandType, Prisma } from "../../generated/prisma";

/** null = không có quyền; { brand: null } = tất cả chi nhánh */
export type LeaveEditScope = { brand: BrandType | null } | null;

export async function getLeaveEditScope(
  userId: number,
  role?: string,
): Promise<LeaveEditScope> {
  if (role === "ADMIN") return { brand: null };
  const row = await prisma.leaveEditor
    .findUnique({ where: { employeeId: userId }, select: { brand: true } })
    .catch((e) => {
      // chưa chạy leave_editor.sql → coi như không có quyền, không làm hỏng trang
      console.error("⚠️ Không đọc được LeaveEditor:", e);
      return null;
    });
  return row ? { brand: row.brand } : null;
}

/** Điều kiện nhân viên nằm trong phạm vi được sửa */
export function scopeEmployeeWhere(
  scope: NonNullable<LeaveEditScope>,
): Prisma.EmployeeWhereInput {
  return scope.brand ? { brand: scope.brand } : {};
}

export function inEditScope(
  scope: LeaveEditScope,
  employeeBrand: BrandType | null | undefined,
) {
  if (!scope) return false;
  return !scope.brand || scope.brand === employeeBrand;
}

export const BRAND_LABEL: Record<string, string> = {
  TBD: "Toyota Bình Dương",
  TMP: "Toyota Mỹ Phước",
};

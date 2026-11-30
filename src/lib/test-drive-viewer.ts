// Quyền xem Thống kê xe lái thử
//  - ADMIN: xem tất cả
//  - Người được Admin cấp (bảng TestDriveViewer): 1 chi nhánh (brand) hoặc tất cả (brand = null)
import { prisma } from "@/lib/prisma";
import type { BrandType } from "../../generated/prisma";

/** null = không có quyền; { brand: null } = tất cả chi nhánh */
export type TestDriveScope = { brand: BrandType | null } | null;

export async function getTestDriveScope(
  userId: number,
  role?: string,
): Promise<TestDriveScope> {
  if (role === "ADMIN") return { brand: null };
  const row = await prisma.testDriveViewer
    .findUnique({ where: { employeeId: userId }, select: { brand: true } })
    .catch((e) => {
      // chưa chạy test_drive_viewer.sql → coi như không có quyền
      console.error("⚠️ Không đọc được TestDriveViewer:", e);
      return null;
    });
  return row ? { brand: row.brand } : null;
}

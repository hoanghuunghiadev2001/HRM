// Quyền xem DS đi trễ / không chấm công
//  - Admin global: tất cả chi nhánh
//  - Admin thường (không global): KHÔNG tự có quyền — phải được cấp như mọi người
//  - Người được Admin global cấp (bảng AttendanceViewer): 1 chi nhánh hoặc tất cả (brand = null)
import "server-only";
import { prisma } from "@/lib/prisma";
import type { BrandType } from "../../generated/prisma";

/** null = không có quyền; { brand: null } = tất cả chi nhánh */
export type AttendanceScope = { brand: BrandType | null } | null;

export async function getAttendanceScope(userId: number): Promise<AttendanceScope> {
  const me = await prisma.employee.findUnique({
    where: { id: userId },
    select: { role: true, global: true, isActive: true },
  });
  if (!me || !me.isActive) return null;
  if (me.role === "ADMIN" && me.global === true) return { brand: null };

  const row = await prisma.attendanceViewer
    .findUnique({ where: { employeeId: userId }, select: { brand: true } })
    .catch((e) => {
      // chưa chạy attendance_viewer.sql → coi như chưa cấp cho ai
      console.error("⚠️ Không đọc được AttendanceViewer:", e);
      return null;
    });
  return row ? { brand: row.brand } : null;
}

"use client";

import { AlarmClock } from "lucide-react";
import ScopedPermissionPage from "@/components/ScopedPermissionPage";

/** Admin global chọn ai được xem DS đi trễ / không chấm công (theo chi nhánh / tất cả) */
export default function LateAttendanceViewersPage() {
  return (
    <ScopedPermissionPage
      apiUrl="/api/report/late-attendance/viewers"
      listKey="viewers"
      icon={<AlarmClock size={20} />}
      title="Quyền xem đi trễ / không chấm công"
      description="Người trong danh sách này thấy mục Trễ / Không chấm công. Người chỉ được xem 1 chi nhánh sẽ chỉ thấy nhân viên chi nhánh đó. Admin global luôn xem tất cả; Admin thường cũng phải được cấp ở đây mới xem được."
      scopeTitle="Phạm vi được xem"
      emptyText="Chưa cấp quyền cho ai — hiện chỉ Admin global xem được"
    />
  );
}

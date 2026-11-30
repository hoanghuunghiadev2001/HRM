"use client";

import { CarFront } from "lucide-react";
import ScopedPermissionPage from "@/components/ScopedPermissionPage";

/** Admin chọn ai được xem Thống kê xe lái thử (theo chi nhánh / tất cả) */
export default function TestDriveViewersPage() {
  return (
    <ScopedPermissionPage
      apiUrl="/api/report/test-drives/viewers"
      listKey="viewers"
      icon={<CarFront size={20} />}
      title="Quyền xem thống kê lái thử"
      description="Chỉ Admin và những người trong danh sách này mới thấy mục Đề xuất → Thống kê lái thử. Người chỉ được xem 1 chi nhánh sẽ chỉ thấy lượt lái thử của nhân viên chi nhánh đó."
      scopeTitle="Phạm vi được xem"
      emptyText="Chưa cấp quyền cho ai — hiện chỉ Admin xem được"
    />
  );
}

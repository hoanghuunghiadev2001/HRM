"use client";

import { PencilLine } from "lucide-react";
import ScopedPermissionPage from "@/components/ScopedPermissionPage";

/** Admin chọn người được cập nhật đơn phép cho mọi người (theo chi nhánh / tất cả) */
export default function LeaveEditorsPage() {
  return (
    <ScopedPermissionPage
      apiUrl="/api/leave/editors"
      listKey="editors"
      icon={<PencilLine size={20} />}
      title="Người cập nhật phép"
      description="Những người này thấy đơn phép của mọi người trong phạm vi được giao và sửa được ngày / giờ / loại phép (kể cả đơn đã duyệt). Mỗi lần sửa phải ghi lý do, được lưu lịch sử và thông báo cho người xin phép + người duyệt."
      scopeTitle="Phạm vi được sửa"
      emptyText="Chưa có ai được giao cập nhật phép"
    />
  );
}

"use client";

import { Eye } from "lucide-react";
import ScopedPermissionPage from "@/components/ScopedPermissionPage";

/** Admin chọn ai được xem TẤT CẢ đề xuất (theo chi nhánh / tất cả) */
export default function ProposalViewersPage() {
  return (
    <ScopedPermissionPage
      apiUrl="/api/proposals/viewers"
      listKey="viewers"
      icon={<Eye size={20} />}
      title="Quyền xem tất cả đề xuất"
      description="Mỗi người chỉ xem được đề xuất mình liên quan (người đề xuất, tạo hộ, ký, duyệt) — kể cả Admin. Những người trong danh sách này thấy thêm tab “Tất cả đề xuất” trong phạm vi chi nhánh được giao (theo chi nhánh của người đề xuất)."
      scopeTitle="Phạm vi được xem"
      emptyText="Chưa cấp cho ai — hiện mỗi người chỉ xem đề xuất mình liên quan"
    />
  );
}

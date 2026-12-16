"use client";

import { Undo2 } from "lucide-react";
import ScopedPermissionPage from "@/components/ScopedPermissionPage";

/** Admin global chọn ai được RÚT đề xuất xe (kể cả đã duyệt), theo chi nhánh / tất cả */
export default function ProposalVehicleCancellersPage() {
  return (
    <ScopedPermissionPage
      apiUrl="/api/proposals/vehicle-cancellers"
      listKey="cancellers"
      icon={<Undo2 size={20} />}
      title="Quyền rút đề xuất xe"
      description="Những người trong danh sách này được rút đề xuất xe nội bộ và đặt xe GSM (kể cả xe lái thử) của nhân viên thuộc chi nhánh được giao — kể cả khi đề xuất ĐÃ ĐƯỢC DUYỆT (trừ đề xuất đã thanh toán). Khi rút bắt buộc nhập lý do; người đề xuất và tất cả người ký / duyệt nhận email + thông báo. Lịch xe đã giữ được giải phóng. Lưu ý: họ chỉ thấy nút Rút ở đề xuất họ xem được — cấp thêm “Quyền xem đề xuất” nếu cần."
      scopeTitle="Phạm vi được rút"
      emptyText="Chưa cấp cho ai — đề xuất đã duyệt hiện không ai rút được"
    />
  );
}

"use client";

import { QrCode } from "lucide-react";
import { VerifyCodeInput } from "@/components/VerifyProposal";

/** Kế toán nhập mã in trên giấy khi không quét được QR */
export default function VerifyIndexPage() {
  return (
    <div className="mx-auto max-w-2xl p-3 sm:p-6">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-[#ff511a]">
          <QrCode size={20} />
        </div>
        <div className="leading-tight">
          <h2 className="m-0 text-xl font-bold text-slate-900">Xác thực đề xuất</h2>
          <p className="m-0 text-xs text-slate-500">
            Quét mã QR trên bản in bằng camera điện thoại, hoặc nhập mã xác
            thực in dưới QR.
          </p>
        </div>
      </div>
      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <VerifyCodeInput />
        <ul className="mb-0 mt-4 space-y-1 pl-5 text-sm text-slate-600">
          <li>Chỉ thanh toán khi trang kết quả hiện màu xanh <b>ĐÃ DUYỆT — CHƯA THANH TOÁN</b>.</li>
          <li>Mở <b>file gốc</b> so với tờ giấy: số tiền, nội dung phải giống hệt.</li>
          <li>Thanh toán xong bấm <b>Đánh dấu đã thanh toán</b> để chặn bản photo đi thanh toán lần nữa.</li>
        </ul>
      </div>
    </div>
  );
}

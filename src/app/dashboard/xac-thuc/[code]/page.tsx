"use client";

import { useParams } from "next/navigation";
import { QrCode } from "lucide-react";
import VerifyProposal from "@/components/VerifyProposal";

/** Trang mở ra khi quét QR trên bản in đề xuất */
export default function VerifyCodePage() {
  const { code } = useParams<{ code: string }>();
  return (
    <div className="p-3 sm:p-6">
      <div className="mx-auto mb-4 flex max-w-4xl items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-[#ff511a]">
          <QrCode size={20} />
        </div>
        <h2 className="m-0 text-xl font-bold text-slate-900">Xác thực đề xuất</h2>
      </div>
      <VerifyProposal code={decodeURIComponent(code)} />
    </div>
  );
}

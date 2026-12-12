"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { App, Button, Input, Modal, Spin, Tag } from "antd";
import dayjs from "dayjs";
import {
  BadgeCheck,
  Ban,
  Banknote,
  Eye,
  FileWarning,
  Printer,
  QrCode,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { formatCurrency } from "@/components/function";

/* eslint-disable @typescript-eslint/no-explicit-any */

const fmt = (d?: string | null) => (d ? dayjs(d).format("HH:mm DD/MM/YYYY") : "—");

const STATUS: Record<string, { label: string; color: string }> = {
  pending_signatures: { label: "Đang chờ ký", color: "gold" },
  waiting_approval: { label: "Đang chờ phê duyệt", color: "orange" },
  approved: { label: "Đã duyệt", color: "green" },
  rejected: { label: "Từ chối", color: "red" },
  cancelled: { label: "Đã rút — không còn hiệu lực", color: "default" },
};
const PERSON: Record<string, { label: string; color: string }> = {
  approved: { label: "Đã đồng ý", color: "green" },
  rejected: { label: "Từ chối", color: "red" },
  pending: { label: "Chưa xử lý", color: "default" },
};

/** Ô nhập mã xác thực (dùng khi không quét được QR) */
export function VerifyCodeInput({ initial = "" }: { initial?: string }) {
  const router = useRouter();
  const [code, setCode] = useState(initial);
  const go = () => {
    const c = code.trim();
    if (c) router.push(`/dashboard/xac-thuc/${encodeURIComponent(c)}`);
  };
  return (
    <div className="flex gap-2">
      <Input
        size="large"
        prefix={<QrCode size={16} className="text-slate-400" />}
        placeholder="Nhập mã xác thực in trên giấy, vd 7K3P-9QXA"
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        onPressEnter={go}
        className="font-mono"
        maxLength={12}
      />
      <Button size="large" type="primary" onClick={go}>
        Kiểm tra
      </Button>
    </div>
  );
}

export default function VerifyProposal({ code }: { code: string }) {
  const { message } = App.useApp();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [payOpen, setPayOpen] = useState(false);
  const [undoOpen, setUndoOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(
        `/api/proposals/verify?code=${encodeURIComponent(code)}`,
        { cache: "no-store" },
      );
      const j = await r.json();
      if (!r.ok) {
        setData(null);
        setError(j.error || "Không kiểm tra được mã");
      } else setData(j);
    } catch {
      setError("Lỗi kết nối máy chủ");
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    load();
  }, [load]);

  const markPaid = async () => {
    setBusy(true);
    try {
      const r = await fetch("/api/proposals/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, note }),
      });
      const j = await r.json();
      if (!r.ok) message.error(j.error || "Không đánh dấu được");
      else {
        message.success("Đã đánh dấu ĐÃ THANH TOÁN");
        setPayOpen(false);
        setNote("");
      }
      await load();
    } finally {
      setBusy(false);
    }
  };

  const undoPaid = async () => {
    if (!note.trim()) return message.warning("Nhập lý do hủy");
    setBusy(true);
    try {
      const r = await fetch("/api/proposals/verify", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, reason: note }),
      });
      const j = await r.json();
      if (!r.ok) message.error(j.error || "Không hủy được");
      else {
        message.success("Đã hủy đánh dấu thanh toán");
        setUndoOpen(false);
        setNote("");
      }
      await load();
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data)
    return (
      <div className="py-24 text-center">
        <Spin size="large" />
      </div>
    );

  if (error)
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border-2 border-red-300 bg-red-50 p-6 text-center">
        <ShieldAlert className="mx-auto text-red-600" size={48} />
        <div className="mt-2 text-xl font-bold text-red-700">KHÔNG HỢP LỆ</div>
        <p className="m-0 mt-1 text-red-700">{error}</p>
        <p className="m-0 mt-3 text-sm text-slate-600">
          Không thanh toán theo bản in này. Kiểm tra lại mã hoặc liên hệ người
          đề xuất.
        </p>
        <div className="mx-auto mt-4 max-w-md">
          <VerifyCodeInput />
        </div>
      </div>
    );

  const p = data.proposal;
  const approved = p.status === "approved";
  const paid = !!data.payment;
  const tampered = data.filesTampered;
  // Màu tổng: đỏ = không được thanh toán, cam = đã thanh toán rồi, xanh = OK
  const verdict = tampered
    ? {
        tone: "red",
        icon: <FileWarning size={44} />,
        title: "FILE ĐÃ BỊ THAY ĐỔI",
        sub: "Nội dung file trên hệ thống khác lúc tải lên. Không thanh toán, báo ngay cho quản lý / IT.",
      }
    : p.status === "cancelled"
      ? {
          tone: "red",
          icon: <Ban size={44} />,
          title: "ĐỀ XUẤT ĐÃ BỊ RÚT",
          sub: "Người đề xuất đã rút đề xuất này, bản in không còn hiệu lực. Không thanh toán.",
        }
    : !approved
      ? {
          tone: "red",
          icon: <Ban size={44} />,
          title: `CHƯA DUYỆT — ${STATUS[p.status]?.label?.toUpperCase() ?? p.status}`,
          sub: "Đề xuất chưa được duyệt xong. Không thanh toán theo bản in này.",
        }
      : paid
        ? {
            tone: "orange",
            icon: <Banknote size={44} />,
            title: "ĐÃ THANH TOÁN",
            sub: `Lúc ${fmt(data.payment.paidAt)} bởi ${data.payment.paidBy?.name ?? "—"}. Không thanh toán lại.`,
          }
        : {
            tone: "green",
            icon: <BadgeCheck size={44} />,
            title: "ĐÃ DUYỆT — CHƯA THANH TOÁN",
            sub: "Đối chiếu số tiền và file gốc bên dưới với tờ giấy trước khi thanh toán.",
          };
  const toneCls: Record<string, string> = {
    red: "border-red-300 bg-red-50 text-red-700",
    orange: "border-orange-300 bg-orange-50 text-orange-700",
    green: "border-green-300 bg-green-50 text-green-700",
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      {/* Kết luận */}
      <div className={`rounded-2xl border-2 p-5 ${toneCls[verdict.tone]}`}>
        <div className="flex items-center gap-4">
          <div className="shrink-0">{verdict.icon}</div>
          <div className="min-w-0">
            <div className="text-xl font-extrabold sm:text-2xl">{verdict.title}</div>
            <p className="m-0 mt-1 text-sm">{verdict.sub}</p>
            {data.payment?.note && (
              <p className="m-0 mt-1 text-sm">Ghi chú: {data.payment.note}</p>
            )}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-white/70 px-3 py-1 font-mono text-sm font-semibold text-slate-800">
            Mã: {data.code}
          </span>
          {data.canMarkPaid && !tampered && (
            <Button
              type="primary"
              size="large"
              icon={<Banknote size={18} />}
              onClick={() => setPayOpen(true)}
            >
              Đánh dấu đã thanh toán
            </Button>
          )}
          {data.canUndoPaid && (
            <Button danger onClick={() => setUndoOpen(true)}>
              Hủy đánh dấu (Admin)
            </Button>
          )}
          {approved && !paid && !data.isAccountant && (
            <span className="text-xs">
              Chỉ người được giao làm kế toán mới đánh dấu thanh toán được.
            </span>
          )}
        </div>
      </div>

      {data.limited && (
        <div className="rounded-2xl bg-white p-5 text-sm text-slate-600 shadow-sm ring-1 ring-slate-200">
          Bản in là <b>đề xuất thật</b> của hệ thống (#{p.id}). Bạn chỉ xem được trạng thái — nội dung,
          file đính kèm và người ký chỉ dành cho người liên quan, kế toán và người được cấp quyền xem đề
          xuất.
        </div>
      )}

      {!data.limited && data.paymentHistory && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          Lịch sử: {data.paymentHistory}
        </div>
      )}

      {!data.limited && (<>
      {/* Thông tin đề xuất */}
      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs text-slate-500">Đề xuất #{p.id}</div>
            <h2 className="m-0 text-lg font-bold text-slate-900">{p.title}</h2>
          </div>
          <Tag color={STATUS[p.status]?.color}>{STATUS[p.status]?.label ?? p.status}</Tag>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <Info label="Người đề xuất" value={`${p.proposer?.name} (${p.proposer?.employeeCode})`} />
          <Info label="Bộ phận" value={p.proposer?.workInfo?.department?.name} />
          <Info label="Ngày tạo" value={fmt(p.createdAt)} />
          {p.vehicleAmount != null && (
            <Info label="Số tiền" value={formatCurrency(p.vehicleAmount)} strong />
          )}
          {p.roAmount != null && <Info label="Giá trị RO" value={formatCurrency(p.roAmount)} />}
          {p.roNumber && <Info label="Số RO" value={p.roNumber} />}
          {p.customerName && <Info label="Khách hàng" value={p.customerName} />}
          {p.vehicleKm != null && <Info label="Số km" value={`${p.vehicleKm} km`} />}
          {(p.pickupPlace || p.dropoffPlace) && (
            <Info label="Lộ trình" value={`${p.pickupPlace || "—"} → ${p.dropoffPlace || "—"}`} />
          )}
        </div>
        {p.vehicleBookings?.length > 0 && (
          <div className="mt-3 text-sm">
            <div className="text-xs text-slate-500">Xe và khung giờ</div>
            {p.vehicleBookings.map((b: any) => (
              <div key={b.id}>
                {b.vehicle?.name} ({b.vehicle?.plateNumber}): {fmt(b.startAt)} → {fmt(b.endAt)}
              </div>
            ))}
          </div>
        )}
        {p.description && (
          <div className="mt-3 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
            {p.description}
          </div>
        )}
      </div>

      {/* File gốc */}
      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <div className="mb-2 font-semibold text-slate-800">
          File gốc trên hệ thống — mở ra so với tờ giấy
        </div>
        {data.files.length === 0 && <div className="text-sm text-slate-500">Không có file đính kèm.</div>}
        <div className="space-y-2">
          {data.files.map((f: any) => (
            <div
              key={f.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3"
            >
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-slate-800">{f.filename}</div>
                <div className="text-xs">
                  {f.intact === true && (
                    <span className="text-green-700">
                      <ShieldCheck size={12} className="mr-1 inline" />
                      Nguyên vẹn từ lúc tải lên · vân tay {f.sha256.slice(0, 12)}…
                    </span>
                  )}
                  {f.intact === false && (
                    <span className="font-semibold text-red-700">
                      <FileWarning size={12} className="mr-1 inline" />
                      ĐÃ BỊ THAY ĐỔI sau khi tải lên
                    </span>
                  )}
                  {f.intact === null && (
                    <span className="text-slate-500">
                      File tải lên trước khi có tính năng vân tay — so kỹ bằng mắt
                    </span>
                  )}
                </div>
              </div>
              <Button
                icon={<Eye size={16} />}
                onClick={() => window.open(`/api/files/view/${f.id}`, "_blank")}
              >
                Xem file gốc
              </Button>
            </div>
          ))}
        </div>
      </div>

      {/* Người ký / duyệt */}
      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <div className="mb-2 font-semibold text-slate-800">Người ký và người duyệt</div>
        <div className="divide-y divide-slate-100 text-sm">
          {[...p.signers.map((s: any) => ({ ...s, role: "Ký" })), ...p.approvers.map((a: any) => ({ ...a, role: "Duyệt" }))].map(
            (x: any, i: number) => (
              <div key={i} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <span className="mr-2 text-xs text-slate-400">{x.role}</span>
                  <span className="font-medium">{x.name}</span>
                  <span className="text-slate-500"> · {x.position || x.employeeCode}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Tag color={PERSON[x.status]?.color} className="!m-0">
                    {PERSON[x.status]?.label ?? x.status}
                  </Tag>
                  <span className="text-xs text-slate-500">{fmt(x.at)}</span>
                </div>
              </div>
            ),
          )}
        </div>
      </div>

      {/* Lịch sử in */}
      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <div className="mb-2 flex items-center gap-2 font-semibold text-slate-800">
          <Printer size={16} /> Đã in {data.printCount} lần
        </div>
        {data.printLogs.length > 0 ? (
          <div className="space-y-1 text-sm text-slate-600">
            {data.printLogs.map((l: any, i: number) => (
              <div key={i}>
                {fmt(l.at)} — {l.by} ({l.employeeCode})
              </div>
            ))}
          </div>
        ) : (
          <div className="text-sm text-slate-500">Chưa có lần in nào được ghi nhận.</div>
        )}
        <p className="m-0 mt-2 text-xs text-slate-500">
          Dòng chân trang “In lần N” trên tờ giấy phải khớp với một lần in ở đây.
        </p>
      </div>

      </>)}

      <Modal
        open={payOpen}
        title="Xác nhận đã thanh toán"
        onCancel={() => setPayOpen(false)}
        onOk={markPaid}
        okText="Đã thanh toán"
        cancelText="Hủy"
        confirmLoading={busy}
      >
        <p>
          Đánh dấu đề xuất <b>#{p.id}</b> đã thanh toán. Sau khi đánh dấu, mọi
          bản in / bản photo khác của đề xuất này khi quét sẽ hiện{" "}
          <b>ĐÃ THANH TOÁN</b>.
        </p>
        <Input.TextArea
          rows={2}
          placeholder="Ghi chú (tùy chọn): số phiếu chi, số tiền đã chi…"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
        />
      </Modal>

      <Modal
        open={undoOpen}
        title="Hủy đánh dấu thanh toán"
        onCancel={() => setUndoOpen(false)}
        onOk={undoPaid}
        okText="Hủy đánh dấu"
        okButtonProps={{ danger: true }}
        cancelText="Đóng"
        confirmLoading={busy}
      >
        <p>Chỉ dùng khi kế toán bấm nhầm. Lý do sẽ được lưu lại và hiển thị trên trang xác thực.</p>
        <Input.TextArea
          rows={2}
          placeholder="Lý do hủy (bắt buộc)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={150}
        />
      </Modal>
    </div>
  );
}

function Info({ label, value, strong }: { label: string; value?: string | null; strong?: boolean }) {
  return (
    <div>
      <span className="text-slate-500">{label}: </span>
      <span className={strong ? "text-base font-bold text-slate-900" : "font-medium text-slate-800"}>
        {value || "—"}
      </span>
    </div>
  );
}

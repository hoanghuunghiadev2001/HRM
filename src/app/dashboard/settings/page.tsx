"use client";

import { useEffect, useState } from "react";
import { Spin, Switch, message } from "antd";
import { Bell, BellRing, Mail, ShieldAlert, Volume2 } from "lucide-react";
import PushDeviceToggle from "@/components/PushDeviceToggle";
import {
  isSoundEnabled,
  playNotificationSound,
  setSoundEnabled,
} from "@/lib/notification-sound";

interface Prefs {
  emailEnabled: boolean;
  pushEnabled: boolean;
}

const Row = ({
  icon,
  title,
  desc,
  checked,
  loading,
  onChange,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
  checked: boolean;
  loading?: boolean;
  onChange: (v: boolean) => void;
}) => (
  <div className="flex items-center justify-between gap-3 py-4">
    <div className="flex min-w-0 items-center gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-[#ff511a]">
        {icon}
      </div>
      <div className="min-w-0 leading-tight">
        <div className="text-sm font-semibold text-slate-800">{title}</div>
        <div className="mt-0.5 text-xs text-slate-500">{desc}</div>
      </div>
    </div>
    <Switch checked={checked} loading={loading} onChange={onChange} />
  </div>
);

export default function NotificationSettingsPage() {
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [saving, setSaving] = useState<keyof Prefs | null>(null);
  const [messageApi, contextHolder] = message.useMessage();
  const [sound, setSound] = useState(true);

  useEffect(() => {
    setSound(isSoundEnabled());
  }, []);

  useEffect(() => {
    fetch("/api/notification-settings", { cache: "no-store" })
      .then((r) => r.json())
      .then((json) => {
        if (typeof json.emailEnabled === "boolean") setPrefs(json);
        else messageApi.error(json.error || "Không tải được cài đặt");
      })
      .catch(() => messageApi.error("Không tải được cài đặt"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = async (key: keyof Prefs, value: boolean) => {
    if (!prefs) return;
    const prev = prefs;
    setPrefs({ ...prefs, [key]: value }); // cập nhật ngay cho mượt
    setSaving(key);
    try {
      const res = await fetch("/api/notification-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: value }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Lưu thất bại");
      setPrefs(json);
      messageApi.success("Đã lưu cài đặt");
    } catch (e) {
      setPrefs(prev);
      messageApi.error(e instanceof Error ? e.message : "Lưu thất bại");
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[720px]">
      {contextHolder}

      <div className="mb-4 flex items-center gap-3 sm:mb-6">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0f2342] to-[#16325f] text-white shadow-lg shadow-slate-900/20">
          <Bell size={20} />
        </div>
        <div>
          <h2 className="m-0 text-xl font-bold text-slate-900 sm:text-2xl">
            Cài đặt thông báo
          </h2>
          <p className="m-0 text-sm text-slate-500">
            Chọn cách bạn nhận thông báo từ hệ thống HRM
          </p>
        </div>
      </div>

      <div className="rounded-2xl bg-white px-4 shadow-sm ring-1 ring-slate-200/70 sm:px-5">
        {!prefs ? (
          <div className="flex justify-center py-10">
            <Spin />
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            <Row
              icon={<Mail size={18} />}
              title="Thông báo qua email"
              desc={
                prefs.emailEnabled
                  ? "Đơn từ, đề xuất, phê duyệt... được gửi vào email của bạn."
                  : "Đã tắt — bạn sẽ không nhận email, chỉ nhận thông báo nổi."
              }
              checked={prefs.emailEnabled}
              loading={saving === "emailEnabled"}
              onChange={(v) => update("emailEnabled", v)}
            />
            <Row
              icon={<BellRing size={18} />}
              title="Thông báo nổi"
              desc={
                prefs.pushEnabled
                  ? "Hiện thông báo trên máy tính / điện thoại đã bật bên dưới."
                  : "Đã tắt — không thiết bị nào hiện thông báo nổi."
              }
              checked={prefs.pushEnabled}
              loading={saving === "pushEnabled"}
              onChange={(v) => update("pushEnabled", v)}
            />
            <Row
              icon={<Volume2 size={18} />}
              title="Âm thanh thông báo"
              desc="Phát tiếng “ting” khi có thông báo mới lúc đang mở HRM (áp dụng cho thiết bị này)."
              checked={sound}
              onChange={(v) => {
                setSoundEnabled(v);
                setSound(v);
                if (v) playNotificationSound(true);
              }}
            />
            <div className="py-4">
              <PushDeviceToggle disabled={!prefs.pushEnabled} />
            </div>
          </div>
        )}
      </div>

      {prefs && !prefs.emailEnabled && !prefs.pushEnabled && (
        <div className="mt-3 flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600 ring-1 ring-red-100">
          <ShieldAlert size={16} className="mt-0.5 shrink-0" />
          <span>
            Bạn đã tắt cả email và thông báo nổi — sẽ không nhận được thông báo
            nào về đơn từ, phê duyệt.
          </span>
        </div>
      )}

      <div className="mt-3 flex items-start gap-2 rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-500 ring-1 ring-slate-100">
        <ShieldAlert size={15} className="mt-0.5 shrink-0 text-slate-400" />
        <span>
          Email đặt lại mật khẩu và kích hoạt tài khoản <b>luôn được gửi</b> qua
          email, kể cả khi bạn tắt thông báo email.
        </span>
      </div>
    </div>
  );
}

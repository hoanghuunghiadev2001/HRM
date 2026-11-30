"use client";

import { useEffect, useState } from "react";
import { App, Button, Modal } from "antd";
import { BellRing } from "lucide-react";
import {
  getActiveRegistration,
  inAppBrowserName,
  iosVersion,
  isIos,
  isStandalone,
  subscribePush,
} from "@/lib/push-client";

type Kind = "ask" | "denied" | "ios-install" | "in-app";

const SNOOZE_KEY = "hrm-push-prompt-snoozed";

/**
 * Khi vào HRM: tự động bật thông báo nổi nếu trình duyệt đã cho phép,
 * còn chưa cho phép thì hiện hộp nhắc người dùng bật ngay.
 * "Để sau" chỉ ẩn trong phiên hiện tại, lần mở web sau sẽ nhắc lại.
 */
export default function PushAutoPrompt() {
  const { message } = App.useApp();
  const [kind, setKind] = useState<Kind | null>(null);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [extra, setExtra] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      if (!window.isSecureContext) return;
      const snoozed = sessionStorage.getItem(SNOOZE_KEY) === "1";

      const inApp = inAppBrowserName();
      if (inApp) {
        if (!snoozed) {
          setExtra(inApp);
          setKind("in-app");
        }
        return;
      }
      if (isIos()) {
        if (!isStandalone()) {
          if (!snoozed) setKind("ios-install");
          return;
        }
        const v = iosVersion();
        if (v !== null && v < 16.04) return;
      }
      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      )
        return;

      // Người dùng đã tắt "thông báo nổi" cho cả tài khoản → tôn trọng, không nhắc
      const prefs = await fetch("/api/notification-settings", {
        cache: "no-store",
      })
        .then((r) => r.json())
        .catch(() => null);
      if (prefs && prefs.pushEnabled === false) return;

      const reg = await getActiveRegistration();
      const sub = await reg.pushManager.getSubscription();
      const qs = sub ? `?endpoint=${encodeURIComponent(sub.endpoint)}` : "";
      const info = await fetch(`/api/push/subscribe${qs}`, {
        cache: "no-store",
      })
        .then((r) => r.json())
        .catch(() => ({}));
      if (cancelled || !info.configured || !info.publicKey) return;
      setPublicKey(info.publicKey);

      const perm = Notification.permission;
      if (perm === "granted") {
        // Đã cho phép → tự bật luôn, không cần hỏi
        if (!sub || !info.subscribed) await subscribePush(info.publicKey);
        return;
      }
      if (snoozed) return;
      setKind(perm === "denied" ? "denied" : "ask");
    };

    // Đợi trang tải xong một chút cho đỡ giật
    const t = setTimeout(() => {
      run().catch((e) => console.warn("[push] auto prompt:", e));
    }, 1500);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, []);

  const close = () => {
    sessionStorage.setItem(SNOOZE_KEY, "1");
    setKind(null);
  };

  const enable = async () => {
    if (!publicKey) return;
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        if (permission === "denied") setKind("denied");
        else message.warning("Bạn chưa cho phép thông báo");
        return;
      }
      await subscribePush(publicKey);
      setKind(null);
      message.success("Đã bật thông báo trên thiết bị này");
    } catch (e) {
      message.error(e instanceof Error ? e.message : "Không bật được thông báo");
    } finally {
      setBusy(false);
    }
  };

  if (!kind) return null;

  const content: Record<Kind, { title: string; body: string }> = {
    ask: {
      title: "Bật thông báo HRM",
      body: "Bật thông báo để nhận ngay đề xuất, duyệt phép, chấm công… mới trên thiết bị này, kể cả khi không mở HRM. Bấm “Bật ngay” rồi chọn “Cho phép” ở hộp hỏi của trình duyệt.",
    },
    denied: {
      title: "Thông báo đang bị chặn",
      body: "Trình duyệt đang chặn thông báo của HRM nên bạn sẽ không nhận được tin mới. Bấm biểu tượng ổ khóa cạnh địa chỉ web → Thông báo → Cho phép, rồi tải lại trang.",
    },
    "ios-install": {
      title: "Bật thông báo trên iPhone/iPad",
      body: "iPhone/iPad chỉ nhận thông báo khi mở HRM từ màn hình chính: bấm Chia sẻ → “Thêm vào MH chính”, mở HRM từ biểu tượng đó rồi bật thông báo.",
    },
    "in-app": {
      title: "Mở bằng trình duyệt để nhận thông báo",
      body: `Bạn đang mở HRM trong ${extra ?? "ứng dụng"}, loại này không nhận được thông báo. Bấm ⋮ / ••• → “Mở bằng trình duyệt” (Chrome trên Android, Safari trên iPhone).`,
    },
  };
  const c = content[kind];

  return (
    <Modal
      open
      centered
      width={420}
      onCancel={close}
      maskClosable={false}
      footer={
        kind === "ask" ? (
          <div className="flex justify-end gap-2">
            <Button onClick={close} disabled={busy}>
              Để sau
            </Button>
            <Button type="primary" loading={busy} onClick={enable}>
              Bật ngay
            </Button>
          </div>
        ) : (
          <Button type="primary" onClick={close}>
            Đã hiểu
          </Button>
        )
      }
    >
      <div className="flex gap-3 pt-2">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-[#ff511a]">
          <BellRing size={22} />
        </div>
        <div>
          <div className="text-base font-semibold text-slate-800">{c.title}</div>
          <p className="m-0 mt-1 text-sm text-slate-600">{c.body}</p>
        </div>
      </div>
    </Modal>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, Switch, message } from "antd";
import { Monitor, Smartphone } from "lucide-react";

type State =
  | "loading"
  | "unsupported" // trình duyệt không hỗ trợ
  | "in-app" // mở trong Zalo / Facebook... (WebView không hỗ trợ)
  | "ios-old" // iOS dưới 16.4
  | "sw-failed" // không đăng ký được service worker
  | "insecure" // không chạy HTTPS
  | "ios-install" // iPhone/iPad: phải "Thêm vào MH chính"
  | "not-configured" // máy chủ chưa có khóa VAPID
  | "denied" // người dùng đã chặn thông báo
  | "off"
  | "on";

// Production: next-pwa sinh /sw.js (đã nạp push-sw.js). Dev: PWA tắt → dùng thẳng push-sw.js
const SW_URL =
  process.env.NODE_ENV === "production" ? "/sw.js" : "/push-sw.js";

const SW_TIMEOUT = 20000;

function withTimeout<T>(p: Promise<T>, ms: number, msg: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(msg)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

/** Đăng ký service worker và chờ nó chạy (active). Lỗi cài đặt → reject rõ ràng. */
async function getActiveRegistration(): Promise<ServiceWorkerRegistration> {
  const reg = await navigator.serviceWorker.register(SW_URL);
  if (reg.active) return reg;
  const worker = reg.installing || reg.waiting;
  if (!worker) return navigator.serviceWorker.ready;
  return withTimeout(
    new Promise<ServiceWorkerRegistration>((resolve, reject) => {
      const check = () => {
        if (worker.state === "activated") resolve(reg);
        else if (worker.state === "redundant")
          reject(
            new Error(
              "Service worker cài thất bại (có file không tải được). Báo IT kiểm tra /sw.js.",
            ),
          );
      };
      worker.addEventListener("statechange", check);
      check();
    }),
    SW_TIMEOUT,
    "Service worker khởi động quá lâu. Tải lại trang rồi thử lại.",
  );
}

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

const isIos = () =>
  typeof navigator !== "undefined" &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

const isStandalone = () =>
  typeof window !== "undefined" &&
  (window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true);

const inAppBrowserName = (): string | null => {
  if (typeof navigator === "undefined") return null;
  const ua = navigator.userAgent;
  if (/Zalo/i.test(ua)) return "Zalo";
  if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return "Facebook / Messenger";
  if (/Instagram/i.test(ua)) return "Instagram";
  if (/musical_ly|TikTok|BytedanceWebview/i.test(ua)) return "TikTok";
  if (/\bLine\//i.test(ua)) return "Line";
  if (/Android/i.test(ua) && /; wv\)/.test(ua)) return "ứng dụng";
  return null;
};

const iosVersion = (): number | null => {
  const m = navigator.userAgent.match(/OS (\d+)[_.](\d+)/);
  return m ? Number(m[1]) + Number(m[2]) / 100 : null;
};

const isMobile = () =>
  typeof navigator !== "undefined" &&
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

const HINT: Partial<Record<State, string>> = {
  unsupported:
    "Trình duyệt này không hỗ trợ thông báo nổi. Android: dùng Chrome / Edge / Samsung Internet; máy tính: Chrome / Edge / Firefox.",
  "ios-old":
    "Cần iOS 16.4 trở lên và mở app từ biểu tượng ngoài màn hình chính.",
  "sw-failed":
    "Không đăng ký được trình nhận thông báo. Thử tải lại trang; nếu vẫn lỗi hãy gửi dòng chi tiết bên dưới cho IT.",
  insecure: "Cần truy cập bằng HTTPS để bật thông báo nổi.",
  "ios-install":
    "iPhone/iPad: bấm Chia sẻ → “Thêm vào MH chính”, mở HRM từ màn hình chính rồi bật lại.",
  "not-configured": "Máy chủ chưa cấu hình thông báo nổi (VAPID).",
  denied:
    "Bạn đã chặn thông báo. Mở cài đặt trang (biểu tượng ổ khóa cạnh địa chỉ) → cho phép Thông báo, rồi tải lại trang.",
};

/** Bật / tắt nhận thông báo nổi trên chính thiết bị đang dùng */
export default function PushDeviceToggle({
  disabled,
}: {
  /** tắt khi người dùng đã tắt "thông báo nổi" cho cả tài khoản */
  disabled?: boolean;
}) {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setDetail(null);
    if (!window.isSecureContext) return setState("insecure");

    const inApp = inAppBrowserName();
    if (inApp) {
      setDetail(inApp);
      return setState("in-app");
    }

    if (isIos()) {
      if (!isStandalone()) return setState("ios-install");
      const v = iosVersion();
      if (v !== null && v < 16.04) return setState("ios-old");
    }

    const missing = [
      !("serviceWorker" in navigator) && "Service Worker",
      !("PushManager" in window) && "Push API",
      !("Notification" in window) && "Notification API",
    ].filter(Boolean) as string[];
    if (missing.length) {
      setDetail(`Thiếu: ${missing.join(", ")}`);
      return setState(isIos() ? "ios-old" : "unsupported");
    }

    let reg: ServiceWorkerRegistration;
    try {
      reg = await getActiveRegistration();
    } catch (e) {
      setDetail(e instanceof Error ? e.message : String(e));
      return setState("sw-failed");
    }
    const sub = await reg.pushManager.getSubscription();
    const qs = sub ? `?endpoint=${encodeURIComponent(sub.endpoint)}` : "";
    const res = await fetch(`/api/push/subscribe${qs}`, { cache: "no-store" });
    const info = await res.json().catch(() => ({}));

    setPublicKey(info.publicKey ?? null);
    if (!info.configured || !info.publicKey) return setState("not-configured");
    if (Notification.permission === "denied") return setState("denied");

    // Trình duyệt còn đăng ký nhưng máy chủ đã mất (vd đổi tài khoản) → gửi lại
    if (sub && !info.subscribed) {
      await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: sub.toJSON() }),
      });
    }
    setState(sub ? "on" : "off");
  }, []);

  useEffect(() => {
    refresh().catch((e) => {
      setDetail(e instanceof Error ? e.message : String(e));
      setState("unsupported");
    });
  }, [refresh]);

  const enable = async () => {
    if (!publicKey) return;
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const reg = await getActiveRegistration();
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await withTimeout(
          reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(publicKey),
          }),
          SW_TIMEOUT,
          "Trình duyệt không phản hồi khi đăng ký thông báo. Thử lại sau.",
        ));
      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: sub.toJSON() }),
      });
      if (!res.ok) throw new Error("Không lưu được đăng ký");
      setState("on");
      message.success("Đã bật thông báo trên thiết bị này");
    } catch (e) {
      message.error(e instanceof Error ? e.message : "Không bật được thông báo");
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setState("off");
    } catch (e) {
      message.error(e instanceof Error ? e.message : "Không tắt được thông báo");
    } finally {
      setBusy(false);
    }
  };

  const sendTest = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/push/test", { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (res.ok) message.info("Đã gửi thông báo thử, kiểm tra màn hình thiết bị");
      else message.error(json.error || "Gửi thử thất bại");
    } finally {
      setBusy(false);
    }
  };

  const hint =
    state === "in-app"
      ? `Bạn đang mở HRM trong trình duyệt của ${detail ?? "ứng dụng"}, loại này không hỗ trợ thông báo nổi. Bấm ⋮ / ••• → “Mở bằng trình duyệt” (Chrome trên Android, Safari trên iPhone) rồi bật lại.`
      : HINT[state];

  const canToggle = (state === "on" || state === "off") && !disabled;

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
            {isMobile() ? <Smartphone size={18} /> : <Monitor size={18} />}
          </div>
          <div className="min-w-0 leading-tight">
            <div className="text-sm font-semibold text-slate-800">
              Thông báo nổi trên thiết bị này
            </div>
            <div className="text-xs text-slate-500">
              {state === "on"
                ? "Đang bật — thiết bị này sẽ hiện thông báo"
                : "Bật để thiết bị này hiện thông báo khi có việc mới"}
            </div>
          </div>
        </div>
        <Switch
          checked={state === "on" && !disabled}
          loading={busy || state === "loading"}
          disabled={!canToggle}
          onChange={(v) => (v ? enable() : disable())}
        />
      </div>

      {hint && (
        <p className="m-0 mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
          {hint}
        </p>
      )}
      {detail && (state === "sw-failed" || state === "unsupported") && (
        <p className="m-0 mt-1 break-words text-[11px] text-slate-400">
          Chi tiết: {detail}
        </p>
      )}
      {state === "on" && !disabled && (
        <Button
          size="small"
          type="link"
          className="!mt-1 !px-0"
          onClick={sendTest}
          disabled={busy}
        >
          Gửi thông báo thử
        </Button>
      )}
    </div>
  );
}

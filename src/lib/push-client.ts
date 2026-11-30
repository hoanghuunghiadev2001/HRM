"use client";

/** Dùng chung cho nút bật thông báo (Cài đặt) và hộp nhắc tự động khi vào web. */

// Production: next-pwa sinh /sw.js (đã nạp push-sw.js). Dev: PWA tắt → dùng thẳng push-sw.js
const FALLBACK_SW = "/push-sw.js";
const SW_URL =
  process.env.NODE_ENV === "production" ? "/sw.js" : FALLBACK_SW;

export const SW_TIMEOUT = 20000;

export function withTimeout<T>(
  p: Promise<T>,
  ms: number,
  msg: string,
): Promise<T> {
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

async function registerAndWait(url: string): Promise<ServiceWorkerRegistration> {
  const reg = await navigator.serviceWorker.register(url, { scope: "/" });
  const worker = reg.installing || reg.waiting;
  if (!worker) {
    if (reg.active) return reg;
    return navigator.serviceWorker.ready;
  }
  return withTimeout(
    new Promise<ServiceWorkerRegistration>((resolve, reject) => {
      const check = () => {
        if (worker.state === "activated") resolve(reg);
        else if (worker.state === "redundant") {
          // Bản mới cài lỗi nhưng bản cũ vẫn chạy → vẫn dùng được
          if (reg.active) resolve(reg);
          else
            reject(
              new Error(
                `Service worker ${url} cài thất bại (có file không tải được).`,
              ),
            );
        }
      };
      worker.addEventListener("statechange", check);
      check();
    }),
    SW_TIMEOUT,
    "Service worker khởi động quá lâu. Tải lại trang rồi thử lại.",
  );
}

/**
 * Đăng ký service worker và chờ nó chạy. Nếu /sw.js (PWA) cài lỗi thì dùng
 * /push-sw.js (chỉ xử lý thông báo) để thông báo nổi vẫn hoạt động.
 */
export async function getActiveRegistration(): Promise<ServiceWorkerRegistration> {
  try {
    return await registerAndWait(SW_URL);
  } catch (e) {
    if (SW_URL === FALLBACK_SW) throw e;
    try {
      return await registerAndWait(FALLBACK_SW);
    } catch (e2) {
      const m1 = e instanceof Error ? e.message : String(e);
      const m2 = e2 instanceof Error ? e2.message : String(e2);
      throw new Error(`${m1} | ${m2}`);
    }
  }
}

export function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export const isIos = () =>
  typeof navigator !== "undefined" &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

export const isStandalone = () =>
  typeof window !== "undefined" &&
  (window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true);

export const inAppBrowserName = (): string | null => {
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

export const iosVersion = (): number | null => {
  const m = navigator.userAgent.match(/OS (\d+)[_.](\d+)/);
  return m ? Number(m[1]) + Number(m[2]) / 100 : null;
};

export const isMobile = () =>
  typeof navigator !== "undefined" &&
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

/** Tạo (hoặc lấy lại) đăng ký push của trình duyệt và lưu lên máy chủ. */
export async function subscribePush(publicKey: string) {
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
  return sub;
}

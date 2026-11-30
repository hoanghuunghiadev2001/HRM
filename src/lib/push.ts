/* eslint-disable @typescript-eslint/no-explicit-any */
// Gửi thông báo nổi (Web Push) tới máy tính / điện thoại đã bật nhận thông báo.
// Chỉ chạy phía server. Không bao giờ throw: lỗi push không được làm hỏng nghiệp vụ.
import "server-only";
import webpush from "web-push";
import { prisma } from "@/lib/prisma";

export type PushPayload = {
  title: string;
  body?: string | null;
  /** Đường dẫn nội bộ mở khi bấm vào thông báo */
  link?: string | null;
  /** Thông báo cùng tag sẽ thay thế nhau thay vì chồng lên */
  tag?: string;
  /** id trong hộp thông báo — bấm vào thông báo sẽ đánh dấu đã đọc */
  notificationId?: number;
};

// Thiết bị lỗi liên tiếp quá số lần này thì bỏ đăng ký
const MAX_FAIL = 5;

const publicKey = () =>
  process.env.VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC || null;
const privateKey = () =>
  process.env.VAPID_PRIVATE_KEY || process.env.VAPID_PRIVATE || null;

let configured: boolean | null = null;

function ensureConfigured(): boolean {
  if (configured !== null) return configured;
  const pub = publicKey();
  const priv = privateKey();
  if (!pub || !priv) {
    console.warn("[push] Chưa cấu hình VAPID_PUBLIC / VAPID_PRIVATE");
    configured = false;
    return false;
  }
  let subject =
    process.env.VAPID_SUBJECT ||
    process.env.VAPID_CONTACT ||
    process.env.EMAIL_USER ||
    "admin@localhost";
  if (!/^(mailto:|https?:\/\/)/.test(subject)) subject = `mailto:${subject}`;
  try {
    webpush.setVapidDetails(subject, pub, priv);
    configured = true;
  } catch (err) {
    console.error("[push] Khóa VAPID không hợp lệ:", err);
    configured = false;
  }
  return configured;
}

export function isPushConfigured() {
  return ensureConfigured();
}

export function getVapidPublicKey(): string | null {
  return publicKey();
}

/** Gửi push tới mọi thiết bị của các nhân viên. Trả về số thiết bị gửi thành công. */
export async function sendPushToEmployees(
  employeeIds: number[],
  payload: PushPayload,
): Promise<number> {
  try {
    if (!employeeIds.length || !ensureConfigured()) return 0;

    const subs = await prisma.pushSubscription.findMany({
      where: { employeeId: { in: [...new Set(employeeIds)] } },
    });
    if (!subs.length) return 0;

    const data = JSON.stringify({
      title: payload.title.slice(0, 120),
      body: payload.body?.slice(0, 300) ?? "",
      link: payload.link ?? "/dashboard",
      tag: payload.tag,
      notificationId: payload.notificationId,
    });

    let ok = 0;
    const dead: number[] = [];
    const failed: number[] = [];
    const succeeded: number[] = [];

    await Promise.all(
      subs.map(async (s) => {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            data,
            { TTL: 24 * 60 * 60, urgency: "high" },
          );
          ok++;
          succeeded.push(s.id);
        } catch (err: any) {
          const code = err?.statusCode;
          // 404/410: trình duyệt đã hủy đăng ký → xóa luôn
          if (code === 404 || code === 410) dead.push(s.id);
          else {
            failed.push(s.id);
            if (s.failCount + 1 >= MAX_FAIL) dead.push(s.id);
            console.error("[push] gửi lỗi", code ?? err?.message);
          }
        }
      }),
    );

    await Promise.all([
      dead.length &&
        prisma.pushSubscription.deleteMany({ where: { id: { in: dead } } }),
      succeeded.length &&
        prisma.pushSubscription.updateMany({
          where: { id: { in: succeeded } },
          data: { lastUsedAt: new Date(), failCount: 0 },
        }),
      failed.length &&
        prisma.pushSubscription.updateMany({
          where: { id: { in: failed.filter((id) => !dead.includes(id)) } },
          data: { failCount: { increment: 1 } },
        }),
    ]);

    return ok;
  } catch (err) {
    console.error("[push] failed:", err);
    return 0;
  }
}

// ── Lấy link + đoạn tóm tắt từ nội dung email ────────────────────────────

const APP_ORIGINS = [
  process.env.detailUrlRequest,
  process.env.APP_URL,
  process.env.NEXT_PUBLIC_APP_URL,
]
  .filter(Boolean)
  .map((u) => {
    try {
      return new URL(u!).origin;
    } catch {
      return null;
    }
  })
  .filter(Boolean) as string[];

/**
 * Link TRANG nội bộ đầu tiên trong email (để bấm thông báo mở đúng trang).
 * Bỏ qua link /api/... — đặc biệt nút "Duyệt / Từ chối" nhanh trong email
 * (/api/proposals/email-action?...&direct=1): lấy nhầm nó thì bấm thông báo là DUYỆT LUÔN.
 */
export function extractInternalLink(html: string): string | null {
  const link = findInternalLink(html);
  // detailUrlRequest có "/" cuối + code nối thêm "/request" → "//request"
  return link ? link.replace(/\/{2,}/g, "/") : null;
}

function findInternalLink(html: string): string | null {
  const re = /href\s*=\s*["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const href = m[1].trim().replace(/&amp;/g, "&");
    let path: string | null = null;
    if (href.startsWith("/") && !href.startsWith("//")) path = href;
    else {
      try {
        const u = new URL(href);
        if (APP_ORIGINS.includes(u.origin))
          path = u.pathname + u.search + u.hash;
      } catch {
        /* không phải URL */
      }
    }
    if (path && !isApiPath(path)) return path;
  }
  return null;
}

/** Link gọi API (duyệt nhanh / tải file) — không dùng làm link mở trang của thông báo */
export function isApiPath(path: string) {
  return /^\/+api\//i.test(path);
}

/** Chuyển HTML email thành đoạn văn bản ngắn cho thông báo. */
export function htmlToSnippet(html: string, max = 240): string {
  const text = html
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, " · ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .replace(/(\s*·\s*)+/g, " · ")
    .replace(/^\s*·\s*|\s*·\s*$/g, "")
    .trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

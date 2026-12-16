/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from "next/server";

function decodeJwt(token: string) {
  try {
    const base64Url = token.split(".")[1];
    if (!base64Url) return null;
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join(""),
    );
    return JSON.parse(jsonPayload);
  } catch (error) {
    return null;
  }
}

// ── Bảo vệ API: mọi /api/* phải đăng nhập (token hợp lệ), trừ các đường dẫn công khai ──
// Mỗi API vẫn tự kiểm tra vai trò (ADMIN, kế toán...) bên trong.
const PUBLIC_API = [
  "/api/auth/login", // đăng nhập
  "/api/auth/logout",
  "/api/zalo/", // đăng nhập / liên kết Zalo (OAuth)
  "/api/proposals/email-action", // nút Duyệt / Từ chối trong email (có token riêng)
  "/api/proposals/grab-report/verify", // QR xác thực trên bản in báo cáo GSM (có mã băm)
  "/api/notifications/active", // thông báo bảo trì hệ thống
  // Server nội bộ đẩy dữ liệu máy chấm công: không có cookie, API tự kiểm tra
  // khóa bí mật ở header "Authorization: Bearer ..." (sai khóa → 401)
  "/api/attendance/sync",
  "/api/attendance/reconcile", // zk-service đối soát dữ liệu (cùng khóa Bearer, chỉ đọc)
  "/api/cron/attendance-alert", // cảnh báo không chấm công vào (khóa Bearer, API tự kiểm tra)
];

const isPublicApi = (pathname: string) =>
  PUBLIC_API.some((p) => (p.endsWith("/") ? pathname.startsWith(p) : pathname === p || pathname.startsWith(p + "/")));

const b64urlToBytes = (s: string) => {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

/** Kiểm tra chữ ký HS256 + hạn dùng của JWT (Web Crypto, chạy được ở Edge) */
async function verifyJwt(token: string): Promise<boolean> {
  try {
    const [h, p, s] = token.split(".");
    if (!h || !p || !s) return false;
    const header = JSON.parse(new TextDecoder().decode(b64urlToBytes(h)));
    if (header.alg !== "HS256") return false;
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(process.env.JWT_SECRET || "your-secret-key"),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const ok = await crypto.subtle.verify(
      "HMAC",
      key,
      b64urlToBytes(s),
      new TextEncoder().encode(`${h}.${p}`),
    );
    if (!ok) return false;
    const payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(p)));
    return !payload.exp || payload.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname.startsWith("/api")) {
    if (req.method === "OPTIONS" || isPublicApi(pathname)) return NextResponse.next();
    const apiToken = req.cookies.get("token-hrm")?.value;
    if (!apiToken || !(await verifyJwt(apiToken)))
      return NextResponse.json(
        { error: "Vui lòng đăng nhập", message: "Vui lòng đăng nhập" },
        { status: 401 },
      );
    return NextResponse.next();
  }

  // 👉 1. Bỏ qua các tài nguyên tĩnh / trang đăng nhập
  if (
    pathname.startsWith("/login") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/images") ||
    pathname.startsWith("/favicon") ||
    pathname.startsWith("/icons") ||
    pathname.startsWith("/storage") ||
    pathname.startsWith("/manifest") ||
    pathname.startsWith("/robots") ||
    // service worker (thông báo nổi / PWA) không được redirect về /login
    pathname === "/sw.js" ||
    pathname === "/push-sw.js" ||
    pathname.startsWith("/workbox-")
  ) {
    return NextResponse.next();
  }

  // Bắt lấy domain thực tế từ Nginx (Tránh bị nhảy về localhost:3000)
  const host =
    req.headers.get("x-forwarded-host") ||
    req.headers.get("host") ||
    "hrm.toyotabinhduong.com.vn";
  const protocol = req.headers.get("x-forwarded-proto") || "https";
  const baseUrl = `${protocol}://${host}`;

  if (process.env.MAINTENANCE_MODE === "true") {
    return NextResponse.rewrite(new URL("/maintenance", baseUrl));
  }

  // Kiểm tra token cho các trang giao diện (UI routes)
  const token = req.cookies.get("token-hrm")?.value;

  const clearTokenAndLogin = () => {
    // Ép redirect về đúng URL Domain HTTPS thực tế thay vì req.url (localhost)
    const loginUrl = new URL("/login", baseUrl);
    // Đăng nhập xong quay lại đúng trang đang mở (vd quét QR xác thực đề xuất)
    if (pathname.startsWith("/dashboard/")) {
      loginUrl.searchParams.set("next", pathname + req.nextUrl.search);
    }
    const response = NextResponse.redirect(loginUrl);
    response.cookies.set("token-hrm", "", { maxAge: 0, path: "/" });
    return response;
  };

  if (!token) {
    return clearTokenAndLogin();
  }

  const payload = decodeJwt(token);
  const user = payload?.user || payload;
  const userBrand = user?.brand;

  if (!userBrand) {
    console.log(
      "❌ Token thiếu thông tin Brand. Tiến hành xóa cookie và logout.",
    );
    return clearTokenAndLogin();
  }

  return NextResponse.next();
}

// Matcher: trang giao diện + /api (API được kiểm tra đăng nhập ở đầu middleware)
export const config = {
  matcher: [
    "/((?!_next|login|favicon|icons|storage|manifest|robots|images|sw\.js|push-sw\.js|workbox-).*)",
  ],
};

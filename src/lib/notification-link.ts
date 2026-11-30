// Link an toàn khi bấm thông báo (chạy được cả server lẫn trình duyệt).
// Thông báo cũ từng lưu nhầm link nút "Duyệt nhanh" trong email
// (/api/proposals/email-action?token-hrm=...&direct=1) → bấm vào là DUYỆT LUÔN.
// Mọi link /api/... đều đổi thành trang tương ứng, không bao giờ gọi API khi bấm thông báo.

function b64urlDecode(s: string): string {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  if (typeof atob === "function") {
    const bin = atob(padded);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }
  return Buffer.from(padded, "base64").toString("utf8");
}

export function safeNotificationLink(link?: string | null): string {
  if (!link) return "/dashboard";
  let url: URL;
  try {
    url = new URL(link, "http://x");
  } catch {
    return "/dashboard";
  }
  if (!/^\/+api\//i.test(url.pathname)) return link;

  // Nút duyệt / từ chối nhanh → mở trang chi tiết đề xuất
  if (url.pathname.includes("/proposals/email-action")) {
    try {
      const token = url.searchParams.get("token-hrm") || "";
      const proposalId = Number(b64urlDecode(token).split("|")[0]);
      if (proposalId > 0) return `/dashboard/proposal/my-proposals/${proposalId}`;
    } catch {
      /* token hỏng */
    }
    return "/dashboard/proposal/my-proposals";
  }
  return "/dashboard";
}

/* Nhận Web Push và hiện thông báo nổi trên máy tính / điện thoại.
 * - Production: được nạp vào /sw.js (next-pwa) qua importScripts.
 * - Development (PWA tắt): được đăng ký trực tiếp làm service worker.
 */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Thông báo", body: event.data ? event.data.text() : "" };
  }

  const title = data.title || "Thông báo mới từ HRM";
  const options = {
    body: data.body || "",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: data.tag || undefined,
    renotify: !!data.tag,
    data: { link: data.link || "/dashboard", notificationId: data.notificationId },
    lang: "vi",
    silent: false,
  };

  event.waitUntil(
    (async () => {
      await self.registration.showNotification(title, options);
      // Báo cho các tab HRM đang mở: cập nhật chuông + phát âm thanh
      const all = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      all.forEach((c) =>
        c.postMessage({ type: "hrm-push", notificationId: data.notificationId }),
      );
    })(),
  );
});

// Thông báo cũ từng mang link nút "Duyệt nhanh" (/api/proposals/email-action...&direct=1)
// → bấm vào là duyệt luôn. Không bao giờ mở link /api/ khi bấm thông báo:
// nút duyệt nhanh → trang chi tiết đề xuất, link API khác → trang chủ.
function safeLink(link) {
  if (!link) return "/dashboard";
  try {
    const u = new URL(link, self.location.origin);
    if (!/^\/+api\//i.test(u.pathname)) return link;
    if (u.pathname.includes("/proposals/email-action")) {
      const t = (u.searchParams.get("token-hrm") || "").replace(/-/g, "+").replace(/_/g, "/");
      const raw = atob(t + "=".repeat((4 - (t.length % 4)) % 4));
      const id = Number(raw.split("|")[0]);
      return id > 0 ? "/dashboard/proposal/my-proposals/" + id : "/dashboard/proposal/my-proposals";
    }
  } catch (e) {
    /* link hỏng */
  }
  return "/dashboard";
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { link, notificationId } = event.notification.data || {};
  const url = new URL(safeLink(link), self.location.origin).href;

  event.waitUntil(
    (async () => {
      // Đánh dấu đã đọc trong hộp thông báo
      if (notificationId) {
        fetch("/api/user-notifications", {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: [notificationId] }),
        }).catch(() => {});
      }
      // Có tab của app đang mở → chuyển tới đó, không thì mở tab mới
      const all = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of all) {
        if (
          new URL(client.url).origin === self.location.origin &&
          "focus" in client
        ) {
          await client.focus();
          if ("navigate" in client) return client.navigate(url);
          return;
        }
      }
      return self.clients.openWindow(url);
    })(),
  );
});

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
    data: { link: data.link || "/dashboard" },
    lang: "vi",
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { link } = event.notification.data || {};
  const url = new URL(link || "/dashboard", self.location.origin).href;

  event.waitUntil(
    (async () => {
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

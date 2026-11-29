// Đổi số phiên bản khi sửa index.html / app.js / style.css để máy người dùng nhận bản mới.
const VERSION = "xe-don-v7";
const SHELL = ["./", "index.html", "style.css", "app.js", "quanly.html", "quanly.js", "excel.js", "common.js", "manifest.webmanifest",
  "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "icons/apple-touch-icon.png", "data/lich-xe.json"];

self.addEventListener("install", e => {
  // Bản mới tự thay bản cũ ngay, trang sẽ tự tải lại.
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("message", e => { if (e.data === "skipWaiting") self.skipWaiting(); });
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // Lịch xe: lấy bản mới trên mạng trước, mất mạng thì dùng bản đã lưu.
  if (url.pathname.endsWith("/data/lich-xe.json")) {
    e.respondWith(fetch(e.request, { cache: "no-store" }).then(r => {
      const copy = r.clone(); caches.open(VERSION).then(c => c.put("data/lich-xe.json", copy)); return r;
    }).catch(() => caches.match("data/lich-xe.json")));
    return;
  }
  // Phần còn lại của ứng dụng: dùng bản đã lưu để mở nhanh, kể cả khi không có mạng.
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then(cs => cs.length ? cs[0].focus() : self.clients.openWindow("./")));
});

// Ứng dụng luôn lấy bản mới nhất khi có mạng; mất mạng (hoặc mạng quá chậm) thì dùng bản đã lưu.
// Đổi VERSION khi thêm/bớt file trong SHELL.
const VERSION = "xe-don-v10";
const SHELL = ["./", "index.html", "style.css", "app.js", "quanly.html", "quanly.js", "excel.js", "common.js", "manifest.webmanifest",
  "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "icons/apple-touch-icon.png", "data/lich-xe.json"];
const TIMEOUT = 4000;

self.addEventListener("install", e => {
  // cache: "reload" bỏ qua bộ nhớ đệm của trình duyệt, để không lưu nhầm file cũ.
  e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith("xe-don-") && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("message", e => { if (e.data === "skipWaiting") self.skipWaiting(); });

function fromNetwork(req) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), TIMEOUT);
    fetch(req, { cache: "no-cache" }).then(r => { clearTimeout(t); resolve(r); }, err => { clearTimeout(t); reject(err); });
  });
}
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.includes("/thuong-lo/")) return; // trang khác trên cùng tên miền
  e.respondWith(
    fromNetwork(e.request).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true })
      .then(hit => hit || caches.match(url.pathname.endsWith("/") ? "./" : "index.html", { ignoreSearch: true }))
      .then(hit => hit || fetch(e.request)))
  );
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then(cs => cs.length ? cs[0].focus() : self.clients.openWindow("./")));
});

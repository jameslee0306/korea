// 무작위 성경목록 하기 — 앱 업데이트 담당
// 앱을 고칠 때마다 VERSION 숫자를 올리면, 설치한 모든 사람의 앱이 다음에 열 때 새 버전으로 바뀝니다.
const VERSION = "2026-12-06-12";
const CACHE = "bible-draw-" + VERSION;
const CORE = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./images/cover14.jpg",
  "./icons/icon-192.png",
  "./icons/icon-512.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("bible-draw-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;           // 글꼴 등 외부 파일은 그대로
  if (url.pathname.includes("/bible/verse/")) return;   // 다른 앱(말씀 펼치기)은 건드리지 않음
  if (url.pathname.endsWith(".mp4")) return;            // 영상은 항상 인터넷에서 바로

  // 화면(HTML)은 항상 최신을 먼저 받아오고, 인터넷이 없을 때만 저장본을 씀
  if (req.mode === "navigate" || url.pathname.endsWith(".html") || url.pathname.endsWith("/")) {
    e.respondWith(
      fetch(req, { cache: "no-store" })
        .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return res; })
        .catch(() => caches.match(req).then((r) => r || caches.match("./index.html")))
    );
    return;
  }

  // 그림·아이콘은 저장본을 먼저 보여주고 뒤에서 새로 받아둠
  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});

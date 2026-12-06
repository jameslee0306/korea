// 무작위 성경목록 하기 — 앱 설치·업데이트·인터넷 없이 쓰기 담당
// 앱을 고칠 때마다 VERSION을 바꾸면, 설치한 모든 사람의 앱이 다음에 열 때 새 버전으로 바뀝니다.
const VERSION = "2026-12-06-off1";
const CACHE = "bible-draw-" + VERSION;
const VCACHE = "bible-draw-videos";          // 영상은 따로 오래 보관 (버전이 바뀌어도 유지)
const CORE = ["./","./index.html","./manifest.webmanifest","./images/cover22.jpg","./icons/icon-192.png","./icons/icon-512.png"];
const VIDEOS = ["./videos/genesis.mp4", "./videos/exodus.mp4", "./videos/leviticus.mp4", "./videos/numbers.mp4", "./videos/deuteronomy.mp4", "./videos/joshua.mp4?v=11", "./videos/judges.mp4?v=11", "./videos/ruth.mp4?v=11", "./videos/1samuel.mp4?v=11", "./videos/2samuel.mp4?v=11", "./videos/2kings.mp4?v=11", "./videos/1chronicles.mp4?v=11", "./videos/2chronicles.mp4?v=11", "./videos/ezra.mp4?v=10", "./videos/nehemiah.mp4?v=1", "./videos/esther.mp4?v=1", "./videos/proverbs.mp4?v=1", "./videos/ecclesiastes.mp4?v=1", "./videos/song.mp4?v=1", "./videos/jeremiah.mp4?v=1", "./videos/lamentations.mp4?v=1", "./videos/ezekiel.mp4?v=1"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

async function tell(msg){ for (const c of await self.clients.matchAll({includeUncontrolled:true})) c.postMessage(msg); }

async function saveVideos(){
  const vc = await caches.open(VCACHE);
  const want = VIDEOS.map(v => new URL(v, self.registration.scope).href);
  for (const req of await vc.keys()) if (!want.includes(req.url)) await vc.delete(req);
  let done = 0;
  for (const url of want){
    if (!(await vc.match(url))){
      try { const r = await fetch(url, {cache:"no-store"}); if (r.ok) await vc.put(url, r); } catch(e) {}
    }
    done++; tell({type:"videos", done, total: want.length});
  }
}

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("bible-draw-") && k !== CACHE && k !== VCACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
  saveVideos();
});

self.addEventListener("message", e => { if (e.data === "save-videos") e.waitUntil(saveVideos()); });

async function videoResponse(req){
  const vc = await caches.open(VCACHE);
  const hit = await vc.match(req.url);
  if (!hit) return fetch(req);
  const range = req.headers.get("range");
  if (!range) return hit;
  const buf = await hit.arrayBuffer(); const size = buf.byteLength;
  const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
  let start = m[1] ? parseInt(m[1]) : 0, end = m[2] ? parseInt(m[2]) : size - 1;
  if (!m[1] && m[2]) { start = size - parseInt(m[2]); end = size - 1; }
  end = Math.min(end, size - 1);
  return new Response(buf.slice(start, end + 1), {status:206, headers:{
    "Content-Type":"video/mp4","Content-Range":`bytes ${start}-${end}/${size}`,"Content-Length":String(end-start+1),"Accept-Ranges":"bytes"}});
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (!url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  if (url.pathname.includes("/bible/verse/")) return;
  if (url.pathname.endsWith(".mp4")) { e.respondWith(videoResponse(req)); return; }
  if (req.mode === "navigate" || url.pathname.endsWith(".html") || url.pathname.endsWith("/")) {
    e.respondWith(fetch(req, {cache:"no-store"})
      .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return res; })
      .catch(() => caches.match(req).then(r => r || caches.match("./index.html"))));
    return;
  }
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; }).catch(() => hit);
    return hit || net;
  }));
});

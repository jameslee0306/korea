// 무작위 성경목록 하기 — 앱 설치·업데이트·인터넷 없이 쓰기 담당
// 앱을 고칠 때마다 VERSION을 바꾸면, 설치한 모든 사람의 앱이 다음에 열 때 새 버전으로 바뀝니다.
const VERSION = "2026-12-06-nt-off1";
const CACHE = "bible-nt-" + VERSION;
const VCACHE = "bible-nt-videos";          // 영상은 따로 오래 보관 (버전이 바뀌어도 유지)
const CORE = ["./","./index.html","./manifest.webmanifest","./images/cover_nt26.jpg","./icons/icon-192.png","./icons/icon-512.png"];
const VIDEOS = ["./videos/mark.mp4?v=1", "./videos/luke.mp4?v=1", "./videos/john.mp4?v=1", "./videos/acts.mp4?v=1", "./videos/romans.mp4?v=1", "./videos/1cor.mp4?v=1", "./videos/2cor.mp4?v=1", "./videos/gal.mp4?v=1", "./videos/eph.mp4?v=1", "./videos/phil.mp4?v=1", "./videos/col.mp4?v=1", "./videos/1thes.mp4?v=1", "./videos/2thes.mp4?v=1", "./videos/1tim.mp4?v=1", "./videos/2tim.mp4?v=1", "./videos/titus.mp4?v=1", "./videos/philem.mp4?v=1", "./videos/heb.mp4?v=1", "./videos/jas.mp4?v=1", "./videos/1pet.mp4?v=1", "./videos/2pet.mp4?v=1", "./videos/1jn.mp4?v=1", "./videos/2jn.mp4?v=1", "./videos/3jn.mp4?v=1", "./videos/jude.mp4?v=1", "./videos/rev.mp4?v=1"];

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
      .then(keys => Promise.all(keys.filter(k => k.startsWith("bible-nt-") && k !== CACHE && k !== VCACHE).map(k => caches.delete(k))))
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

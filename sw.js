/* 하키 일지 오프라인 캐시 (자동 생성: scripts/build-sw.mjs) */
const CACHE = 'hockey-journal-eeb8b1c7a1bb';
const FILES = [
  "./",
  "./assets/app-icon-B-r3e_ZF.png",
  "./assets/index-BD5JcG5h.css",
  "./assets/index-Ditf_zBa.js",
  "./assets/level-01-DtbdEovh.png",
  "./assets/level-02-B65GSh9B.png",
  "./assets/level-03-MZgCxalj.png",
  "./assets/level-04-C_RsvPXE.png",
  "./assets/level-05-B0FuObWl.png",
  "./assets/level-06-Cg1e3wZi.png",
  "./assets/level-07-BveE1f_G.png",
  "./assets/level-08-DnhTwlwq.png",
  "./assets/player-D5x1U5gg.webp",
  "./assets/title-BasPdRdF.webp",
  "./favicon.png",
  "./icons/apple-touch-icon-v2.png",
  "./icons/icon-192-v2.png",
  "./icons/icon-512-v2.png",
  "./icons/icon-maskable-512-v2.png",
  "./index.html",
  "./manifest.webmanifest"
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('hockey-journal-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

// 링크장처럼 인터넷이 약한 곳에서도 바로 열리도록 저장해 둔 파일을 먼저 쓴다.
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // 캘린더 받아 오기 같은 서버 함수는 저장하지 않고 늘 새로 받는다
  if (url.pathname.startsWith('/api/')) return;
  // 화면(HTML)은 늘 새 버전을 먼저 받고, 인터넷이 없을 때만 저장해 둔 것을 쓴다
  // (홈 화면 앱이 예전 버전에 머물지 않도록)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('./index.html').then((hit) => hit || Response.error())),
    );
    return;
  }
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(
      (hit) =>
        hit ||
        fetch(request).then((response) => {
          if (response.ok && url.pathname.includes('/assets/')) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        }),
    ),
  );
});

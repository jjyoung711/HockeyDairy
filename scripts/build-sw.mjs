// 웹 빌드(dist-web)의 파일 목록으로 오프라인용 service worker(sw.js)를 만든다.
// 파일 내용이 바뀌면 캐시 이름도 바뀌어, 다음에 앱을 열 때 새 버전으로 바뀐다.
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

const dir = process.argv[2] ?? 'dist-web';
const SKIP = new Set(['sw.js', '_redirects', 'index.single.html']);

async function walk(folder) {
  const entries = await readdir(folder, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(path)));
    else if (!SKIP.has(entry.name)) files.push(path);
  }
  return files;
}

const paths = (await walk(dir)).sort();
const hash = createHash('sha256');
for (const path of paths) hash.update(relative(dir, path)).update(await readFile(path));
const version = hash.digest('hex').slice(0, 12);
const files = ['./', ...paths.map((path) => `./${relative(dir, path).split('\\').join('/')}`)];

const sw = `/* 하키 일지 오프라인 캐시 (자동 생성: scripts/build-sw.mjs) */
const CACHE = 'hockey-journal-${version}';
const FILES = ${JSON.stringify(files, null, 2)};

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
`;
await writeFile(join(dir, 'sw.js'), sw);
console.log(`sw.js: ${files.length}개 파일, 버전 ${version}`);

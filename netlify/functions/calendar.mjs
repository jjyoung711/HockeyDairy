// 구글·아이폰(iCloud)·아웃룩 캘린더 구독 주소(iCal)를 대신 받아 오는 작은 서버 함수.
// 브라우저는 다른 사이트의 캘린더 파일을 바로 읽을 수 없어서(CORS), 앱과 같은 주소(/api/calendar)에서 받아 준다.
// 아무 주소나 받지 않도록 캘린더 회사 주소만 허락한다.

const ALLOWED_HOSTS = [/^calendar\.google\.com$/, /^([a-z0-9-]+\.)?icloud\.com$/, /^outlook\.(live|office365|office)\.com$/];
const MAX_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;

export function checkCalendarUrl(raw) {
  if (typeof raw !== 'string' || raw.length > 2000) return null;
  let url;
  try {
    url = new URL(raw.trim().replace(/^webcals?:\/\//i, 'https://'));
  } catch {
    return null;
  }
  if (url.protocol === 'http:') url.protocol = 'https:';
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return null;
  if (!ALLOWED_HOSTS.some((pattern) => pattern.test(url.hostname.toLowerCase()))) return null;
  return url;
}

function reply(status, body, type = 'text/plain; charset=utf-8') {
  return new Response(body, { status, headers: { 'content-type': type, 'cache-control': 'no-store' } });
}

async function readLimited(response) {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw new Error('too-big');
    }
    chunks.push(value);
  }
  return new TextDecoder('utf-8').decode(Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))));
}

export default async function handler(request) {
  if (request.method !== 'GET') return reply(405, '지원하지 않는 요청이에요.');
  let url = checkCalendarUrl(new URL(request.url).searchParams.get('url'));
  if (!url) return reply(400, '구글·아이폰·아웃룩 캘린더 주소만 연결할 수 있어요.');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    // 넘겨주기(redirect)도 캘린더 회사 주소일 때만 따라간다
    for (let hop = 0; ; hop += 1) {
      const response = await fetch(url, { redirect: 'manual', signal: controller.signal, headers: { accept: 'text/calendar, */*' } });
      if (response.status >= 300 && response.status < 400) {
        const next = checkCalendarUrl(new URL(response.headers.get('location') ?? '', url).toString());
        if (!next || hop >= MAX_REDIRECTS) return reply(502, '캘린더 주소가 다른 곳으로 넘어가서 읽지 못했어요.');
        url = next;
        continue;
      }
      if (response.status === 404 || response.status === 403 || response.status === 401) return reply(404, '캘린더를 찾지 못했어요. 주소가 맞는지, 공유가 켜져 있는지 확인해 주세요.');
      if (!response.ok) return reply(502, '캘린더 회사에서 답이 없어요. 잠시 뒤에 다시 해 주세요.');
      const text = await readLimited(response);
      if (!/BEGIN:VCALENDAR/i.test(text)) return reply(422, '캘린더 파일이 아니에요. iCal 주소를 넣어 주세요.');
      return reply(200, text, 'text/calendar; charset=utf-8');
    }
  } catch (error) {
    if (error instanceof Error && error.message === 'too-big') return reply(413, '캘린더가 너무 커요.');
    return reply(504, '캘린더를 받아 오지 못했어요. 잠시 뒤에 다시 해 주세요.');
  } finally {
    clearTimeout(timer);
  }
}

export const config = { path: '/api/calendar' };

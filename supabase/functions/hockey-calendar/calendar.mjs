// 구글·아이폰(iCloud)·아웃룩 캘린더 구독 주소(iCal)를 대신 받아 오는 작은 서버 함수 (Supabase Edge Function, index.ts가 연다).
// 브라우저는 다른 사이트의 캘린더 파일을 바로 읽을 수 없어서(CORS), 이 함수가 받아서 웹앱에만 돌려준다.
// 아무 주소나 받지 않도록 캘린더 회사 주소만 허락한다.
// 네이버 캘린더는 구독 주소 대신 CalDAV(아이디 + 애플리케이션 비밀번호)로 받아 iCal 한 파일로 묶어 준다. 비밀번호는 저장·기록하지 않는다.

/** 이 함수를 부를 수 있는 웹앱 주소 (GitHub Pages) */
const APP_ORIGINS = ['https://jjyoung711.github.io'];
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
  const decoder = new TextDecoder('utf-8');
  let text = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw new Error('too-big');
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

export const NAVER_CALDAV = 'https://caldav.calendar.naver.com/';
const P = '(?:[A-Za-z][\\w.-]*:)?';
const PROPFIND = (props) => `<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop>${props}</d:prop></d:propfind>`;
const QUERY = '<?xml version="1.0" encoding="utf-8"?><c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:getetag/><c:calendar-data/></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"/></c:comp-filter></c:filter></c:calendar-query>';
const MULTIGET = (hrefs) => `<?xml version="1.0" encoding="utf-8"?><c:calendar-multiget xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:getetag/><c:calendar-data/></d:prop>${hrefs.map((href) => `<d:href>${escapeXml(href)}</d:href>`).join('')}</c:calendar-multiget>`;

function escapeXml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function unescapeXml(text) {
  const cdata = /^\s*<!\[CDATA\[([\s\S]*)\]\]>\s*$/.exec(text);
  if (cdata) return cdata[1];
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}
/** 이름이 name인 태그들의 속 (d:·D:·cal: 같은 접두어는 서버마다 달라서 가리지 않는다) */
function inner(xml, name) {
  return [...xml.matchAll(new RegExp(`<${P}${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${P}${name}\\s*>`, 'g'))].map((match) => match[1]);
}
const hasTag = (xml, name) => new RegExp(`<${P}${name}(?:\\s[^>]*)?/?>`).test(xml);

/**
 * CalDAV 캘린더의 일정(VEVENT)을 모두 받아 iCal 한 파일로 묶는다.
 * 사용자 → 캘린더 모음 → 캘린더들 → 일정 순서로 찾아가고, base와 다른 서버로는 가지 않는다.
 */
export async function fetchCalDav({ base, user, password, fetcher = fetch, signal }) {
  const origin = new URL(base);
  const auth = `Basic ${btoa(String.fromCharCode(...new TextEncoder().encode(`${user}:${password}`)))}`;
  let total = 0;
  const dav = async (method, target, depth, body) => {
    let url = target;
    for (let hop = 0; ; hop += 1) {
      const response = await fetcher(url, { method, redirect: 'manual', signal, body, headers: { authorization: auth, depth, 'content-type': 'application/xml; charset=utf-8', accept: 'application/xml, text/xml' } });
      if (response.status === 401 || response.status === 403) throw new Error('auth');
      if (response.status >= 300 && response.status < 400 && hop < MAX_REDIRECTS) {
        url = same(response.headers.get('location') ?? '', url);
        if (!url) throw new Error('moved');
        continue;
      }
      if (response.status !== 207 && !response.ok) throw new Error(`status-${response.status}`);
      const text = await readLimited(response);
      total += text.length;
      if (total > MAX_BYTES) throw new Error('too-big');
      return { url, text };
    }
  };
  const same = (href, from) => {
    try {
      const url = new URL(unescapeXml(href.trim()), from);
      return url.origin === origin.origin ? url : null;
    } catch {
      return null;
    }
  };
  const firstHref = (xml, name, from) => {
    const block = inner(xml, name)[0];
    const href = block ? inner(block, 'href')[0] : undefined;
    return href ? same(href, from) : null;
  };

  const root = await dav('PROPFIND', origin, '0', PROPFIND('<d:current-user-principal/>'));
  const principal = firstHref(root.text, 'current-user-principal', root.url) ?? root.url;
  const who = await dav('PROPFIND', principal, '0', PROPFIND('<c:calendar-home-set/>'));
  const home = firstHref(who.text, 'calendar-home-set', who.url) ?? who.url;
  const list = await dav('PROPFIND', home, '1', PROPFIND('<d:resourcetype/><c:supported-calendar-component-set/>'));
  const calendars = inner(list.text, 'response').flatMap((response) => {
    const type = inner(response, 'resourcetype')[0] ?? '';
    const parts = inner(response, 'supported-calendar-component-set')[0];
    if (!hasTag(type, 'calendar') || (parts && !/name\s*=\s*["']VEVENT["']/i.test(parts))) return [];
    const href = inner(response, 'href')[0];
    const url = href ? same(href, list.url) : null;
    return url ? [url] : [];
  });

  const events = [];
  const take = (xml) => {
    let missing = [];
    for (const response of inner(xml, 'response')) {
      const data = inner(response, 'calendar-data')[0];
      if (data && data.trim()) {
        for (const event of unescapeXml(data).match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g) ?? []) events.push(event);
      } else {
        const href = inner(response, 'href')[0];
        if (href && /\.ics$/i.test(href.trim())) missing.push(href.trim());
      }
    }
    return missing;
  };
  await Promise.all(
    calendars.map(async (calendar) => {
      const missing = take((await dav('REPORT', calendar, '1', QUERY)).text);
      // 일정 내용을 같이 주지 않는 서버는 100개씩 다시 달라고 한다
      for (let start = 0; start < missing.length; start += 100) take((await dav('REPORT', calendar, '1', MULTIGET(missing.slice(start, start + 100)))).text);
    }),
  );
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//hockey-journal//caldav//KO', ...events, 'END:VCALENDAR'].join('\r\n');
}

const NAVER_ID = /^[a-z0-9_-]{1,40}$/i;

async function naverCalendar(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const user = typeof body?.id === 'string' ? body.id.trim().replace(/@naver\.com$/i, '') : '';
  const password = typeof body?.password === 'string' ? body.password.replace(/\s+/g, '') : '';
  if (body?.provider !== 'naver' || !NAVER_ID.test(user) || !password || password.length > 100) return reply(400, '네이버 아이디와 애플리케이션 비밀번호를 넣어 주세요.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return reply(200, await fetchCalDav({ base: NAVER_CALDAV, user, password, signal: controller.signal }), 'text/calendar; charset=utf-8');
  } catch (error) {
    const reason = error instanceof Error ? error.message : '';
    if (reason === 'auth') return reply(401, '네이버 아이디나 애플리케이션 비밀번호가 맞지 않아요.');
    if (reason === 'too-big') return reply(413, '캘린더가 너무 커요.');
    return reply(504, '네이버 캘린더를 받아 오지 못했어요. 잠시 뒤에 다시 해 주세요.');
  } finally {
    clearTimeout(timer);
  }
}

async function handle(request) {
  if (request.method === 'POST') return naverCalendar(request);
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

export default {
  async fetch(request) {
    // 웹앱 주소에서 온 요청에만 브라우저가 답을 읽게 한다
    const origin = request.headers.get('origin');
    const cors = origin && APP_ORIGINS.includes(origin) ? { 'access-control-allow-origin': origin, vary: 'origin' } : {};
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'authorization, apikey, content-type', 'access-control-max-age': '86400' } });
    }
    const response = await handle(request);
    for (const [name, value] of Object.entries(cors)) response.headers.set(name, value);
    return response;
  },
};

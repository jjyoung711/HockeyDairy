import type { AppData, Team } from '../../../domain/types';
import type { LocalDateKey } from '../../../utils/localDate';
import { calendarToLines } from './calendarImport';
import { parseRecordText, type ImportParseResult } from './parseRecordText';

/**
 * 캘린더 자동 연결: 구글·아이폰 캘린더의 구독 주소(iCal)를 한 번 넣어 두면,
 * 앱을 열 때마다 지난 하키 일정 중 아직 안 가져온 것만 기록으로 넣는다.
 * (캘린더 → 앱 한 방향. 캘린더만 고치면 된다)
 *
 * 다른 사이트의 캘린더 파일은 브라우저가 바로 읽지 못해서, 웹앱(넷리파이)의 /api/calendar 가 대신 받아 준다.
 */

/** 웹앱 빌드에서만 켜진다 (Claude 링크·개발 화면에는 받아 줄 서버가 없다) */
export const CALENDAR_PROXY = import.meta.env.VITE_CALENDAR_PROXY ?? '';
export const CALENDAR_FEED_ENABLED = CALENDAR_PROXY !== '';

const STORAGE_KEY = 'hockey-journal:calendar-feed';
/** 앱을 자주 열어도 이 간격보다 자주 받아 오지 않는다 */
export const FEED_SYNC_INTERVAL_MS = 10 * 60 * 1000;
const MAX_SEEN = 5000;

export interface CalendarFeed {
  url: string;
  /** 마지막으로 잘 받아 온 때 (ISO) */
  lastSync: string | null;
  /** 마지막으로 받아 오려고 한 때 (실패해도) */
  lastAttempt: string | null;
  /** 마지막으로 실패한 이유 (성공하면 비운다) */
  lastError: string | null;
  /** 이미 본 일정 줄: 지운 기록이 다시 들어오지 않도록 */
  seen: string[];
}

const ALLOWED_HOSTS = [/^calendar\.google\.com$/, /^([a-z0-9-]+\.)?icloud\.com$/, /^outlook\.(live|office365|office)\.com$/];

/** 붙여 넣은 주소를 확인한다. webcal:// 은 https:// 로 바꾼다. */
export function normalizeFeedUrl(raw: string): { ok: true; url: string } | { ok: false; error: string } {
  const text = raw.trim();
  if (!text) return { ok: false, error: '캘린더 주소를 붙여 넣어 주세요.' };
  let url: URL;
  try {
    url = new URL(text.replace(/^webcals?:\/\//i, 'https://'));
  } catch {
    return { ok: false, error: '주소 모양이 아니에요. 복사한 링크를 그대로 붙여 넣어 주세요.' };
  }
  if (url.protocol === 'http:') url.protocol = 'https:';
  if (url.protocol !== 'https:' || !ALLOWED_HOSTS.some((pattern) => pattern.test(url.hostname.toLowerCase()))) {
    return { ok: false, error: '구글·아이폰·아웃룩 캘린더 주소만 연결할 수 있어요.' };
  }
  if (url.hostname === 'calendar.google.com' && !/\/ical\//.test(url.pathname)) {
    return { ok: false, error: '구글은 "iCal 형식의 비공개 주소"를 넣어 주세요. (…/ical/…/basic.ics)' };
  }
  return { ok: true, url: url.toString() };
}

export function readFeed(): CalendarFeed | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<CalendarFeed>;
    if (typeof value.url !== 'string' || !value.url) return null;
    return {
      url: value.url,
      lastSync: typeof value.lastSync === 'string' ? value.lastSync : null,
      lastAttempt: typeof value.lastAttempt === 'string' ? value.lastAttempt : null,
      lastError: typeof value.lastError === 'string' ? value.lastError : null,
      seen: Array.isArray(value.seen) ? value.seen.filter((line): line is string => typeof line === 'string') : [],
    };
  } catch {
    return null;
  }
}

export function writeFeed(feed: CalendarFeed | null) {
  try {
    if (feed) window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...feed, seen: feed.seen.slice(-MAX_SEEN) }));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* 저장하지 못해도 앱은 그대로 */
  }
  window.dispatchEvent(new Event(FEED_CHANGED));
}

/** 같은 탭 안에서 연결 상태가 바뀌었음을 알린다 */
export const FEED_CHANGED = 'hockey-journal:calendar-feed-changed';

/** 캘린더 파일을 받아 온다 (웹앱의 /api/calendar 를 거쳐) */
export async function fetchFeedText(url: string, fetcher: typeof fetch = fetch): Promise<string> {
  if (!CALENDAR_FEED_ENABLED) throw new Error('캘린더 자동 연결은 홈 화면 웹앱에서만 돼요.');
  let response: Response;
  try {
    response = await fetcher(`${CALENDAR_PROXY}?url=${encodeURIComponent(url)}`, { cache: 'no-store' });
  } catch {
    throw new Error('인터넷에 연결되지 않았어요. 잠시 뒤에 다시 해 주세요.');
  }
  const text = await response.text();
  if (!response.ok) throw new Error(text && text.length < 200 && !/<html/i.test(text) ? text : '캘린더를 받아 오지 못했어요.');
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error('캘린더 파일이 아니에요. iCal 주소를 넣어 주세요.');
  return text;
}

/** 캘린더 내용 → 지난 하키 일정 줄 (오늘까지) */
export function feedLines(text: string, teams: readonly Team[], today: LocalDateKey): string[] {
  const result = calendarToLines([{ name: '연결된 캘린더', text }], { teams, today });
  return result.text ? result.text.split('\n') : [];
}

export interface FeedSyncPlan {
  /** 이번에 처음 본 일정 줄 */
  freshLines: string[];
  /** 새 줄을 읽은 결과 (넣을 기록·새로 만들 팀) */
  parsed: ImportParseResult;
  /** 다음부터 건너뛸 줄 (이번 것까지) */
  seen: string[];
}

/** 아직 안 본 일정만 골라 기록으로 읽는다. 팀 이름 없는 하키 일정은 팀 미정, 처음 보는 팀은 새 팀으로. */
export function planFeedSync(text: string, data: Pick<AppData, 'teams' | 'records'>, seen: readonly string[], today: LocalDateKey): FeedSyncPlan {
  const lines = feedLines(text, data.teams, today);
  const known = new Set(seen);
  const freshLines = [...new Set(lines.filter((line) => !known.has(line)))];
  const parsed = parseRecordText(freshLines.join('\n'), {
    teams: data.teams,
    existing: data.records,
    today,
    fallbackTeam: 'undecided',
    unknownTeams: 'create',
  });
  return { freshLines, parsed, seen: [...seen, ...freshLines] };
}

export function feedDue(feed: CalendarFeed, now = Date.now()): boolean {
  const stamp = feed.lastAttempt ?? feed.lastSync;
  if (!stamp) return true;
  const last = Date.parse(stamp);
  return !Number.isFinite(last) || now - last >= FEED_SYNC_INTERVAL_MS;
}

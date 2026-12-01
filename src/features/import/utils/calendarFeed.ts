import { UNKNOWN_OPPONENT } from '../../../domain/recordKinds';
import type { AppData, HockeyRecord, RecordId, RecordInput, Team } from '../../../domain/types';
import type { LocalDateKey } from '../../../utils/localDate';
import { calendarToLines, isHockeyTitle, type CalendarRow } from './calendarImport';
import { isNewTeamId, parseRecordText, type ImportParseResult } from './parseRecordText';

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
  /** 예전 방식으로 본 일정 줄 (지금은 events를 쓴다) */
  seen: string[];
  /** 본 일정 (열쇠 UID@날짜 → 마지막으로 본 줄, 만든 기록). 지운 기록이 다시 들어오지 않고, 제목을 고치면 기록도 고친다 */
  events: Record<string, FeedEvent>;
}

export interface FeedEvent {
  line: string;
  /** 이 일정으로 앱이 만든 기록 */
  recordId?: RecordId;
  /** 그 기록을 앱이 마지막으로 쓴 때 (updatedAt). 다르면 사용자가 앱에서 고친 것 */
  stamp?: string;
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
      events: readEvents(value.events),
    };
  } catch {
    return null;
  }
}

function readEvents(raw: unknown): Record<string, FeedEvent> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, FeedEvent> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue;
    const item = value as Partial<FeedEvent>;
    if (typeof item.line !== 'string') continue;
    out[key] = { line: item.line, ...(typeof item.recordId === 'string' ? { recordId: item.recordId } : {}), ...(typeof item.stamp === 'string' ? { stamp: item.stamp } : {}) };
  }
  return out;
}

/** 오래된 일정부터 덜어 내 크기를 지킨다 */
function trimEvents(events: Record<string, FeedEvent>): Record<string, FeedEvent> {
  const keys = Object.keys(events);
  if (keys.length <= MAX_SEEN) return events;
  const keep = keys.sort((a, b) => (a.slice(a.lastIndexOf('@')) < b.slice(b.lastIndexOf('@')) ? -1 : 1)).slice(-MAX_SEEN);
  return Object.fromEntries(keep.map((key) => [key, events[key] as FeedEvent]));
}

export function writeFeed(feed: CalendarFeed | null) {
  try {
    if (feed) window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...feed, seen: feed.seen.slice(-MAX_SEEN), events: trimEvents(feed.events) }));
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

/** 캘린더 내용 → 지난 하키 일정 (오늘까지) */
export function feedRows(text: string, teams: readonly Team[], today: LocalDateKey): CalendarRow[] {
  // 자동으로 넣는 쪽이라 애매한 일정은 빼고 하키 일정만
  return calendarToLines([{ name: '연결된 캘린더', text }], { teams, today }).rows.filter((row) => !row.doubtful);
}

export function feedLines(text: string, teams: readonly Team[], today: LocalDateKey): string[] {
  return feedRows(text, teams, today).map((row) => row.line);
}

export interface FeedUpdate {
  key: string;
  recordId: RecordId;
  input: RecordInput;
  /** 기록을 앱이 만든 일정이면 고친 뒤에도 계속 이어 둔다 */
  linked: boolean;
}

export interface FeedSyncPlan {
  /** 처음 본 일정 줄 */
  freshLines: string[];
  /** 처음 본 일정을 읽은 결과 (넣을 기록·새로 만들 팀) */
  parsed: ImportParseResult;
  /** parsed.inputs 순서대로, 그 기록을 만든 일정 열쇠 */
  addKeys: string[];
  /** 제목이 바뀌었거나 점수가 새로 적힌 일정으로 고칠 기록 */
  updates: FeedUpdate[];
  /** 다음에 쓸 '본 일정' (넣고 고친 뒤 기록 id를 채운다) */
  events: Record<string, FeedEvent>;
}

function inputOf(record: HockeyRecord): RecordInput {
  const { id: _id, createdAt: _created, updatedAt: _updated, ...input } = record;
  return input;
}

/**
 * 점수 채우기: 앱에 있는 같은 날·같은 팀 경기에 점수가 비어 있고, 캘린더에 점수가 적혔으면 채운다.
 * (사용자가 앱에서 쓴 다른 내용은 건드리지 않는다)
 */
function fillScore(records: readonly HockeyRecord[], input: RecordInput, preferId?: RecordId): { recordId: RecordId; input: RecordInput } | null {
  if (input.kind !== 'match' || input.myScore === null || input.opponentScore === null) return null;
  const target =
    records.find((record) => record.id === preferId && record.kind === 'match') ??
    records.find((record) => record.kind === 'match' && record.date === input.date && record.teamId === input.teamId);
  if (!target || target.kind !== 'match' || target.myScore !== null) return null;
  const current = inputOf(target);
  if (current.kind !== 'match') return null;
  return {
    recordId: target.id,
    input: {
      ...current,
      myScore: input.myScore,
      opponentScore: input.opponentScore,
      opponentName: current.opponentName === UNKNOWN_OPPONENT && input.opponentName !== UNKNOWN_OPPONENT ? input.opponentName : current.opponentName,
    },
  };
}

/**
 * 캘린더와 앱을 맞춘다.
 * - 처음 본 일정: 기록으로 넣는다 (팀 이름 없는 하키 일정은 팀 미정, 처음 보는 팀은 새 팀).
 * - 제목이 바뀐 일정(예: 점수를 나중에 적음): 앱이 만든 기록을 사용자가 고치지 않았으면 새 제목대로 고친다.
 *   사용자가 고쳤거나 앱에 원래 있던 기록이면 비어 있는 점수만 채운다.
 * - 앱에서 지운 기록은 다시 넣지 않는다.
 */
export function planFeedSync(text: string, data: Pick<AppData, 'teams' | 'records'>, feed: Pick<CalendarFeed, 'seen' | 'events'>, today: LocalDateKey): FeedSyncPlan {
  const rows = feedRows(text, data.teams, today);
  const legacy = new Set(feed.seen);
  const events: Record<string, FeedEvent> = { ...feed.events };
  const fresh: CalendarRow[] = [];
  const changed: CalendarRow[] = [];
  for (const row of rows) {
    const previous = events[row.key];
    if (previous) {
      if (previous.line !== row.line) changed.push(row);
    } else if (legacy.has(row.line)) {
      events[row.key] = { line: row.line };
    } else if (!fresh.some((item) => item.key === row.key)) {
      fresh.push(row);
    }
  }

  const options = { teams: data.teams, today, fallbackTeam: 'undecided' as const, unknownTeams: 'create' as const };
  const parsed = parseRecordText(fresh.map((row) => row.line).join('\n'), { ...options, existing: data.records });
  const addKeys: string[] = [];
  const updates: FeedUpdate[] = [];
  for (const result of parsed.rows) {
    const row = fresh[result.line - 1];
    if (!row) continue;
    events[row.key] = { line: row.line };
    if (result.status === 'ready') addKeys.push(row.key);
    else if (result.status === 'skipped' && result.input) {
      const fill = fillScore(data.records, result.input);
      if (fill) updates.push({ key: row.key, ...fill, linked: false });
    }
  }

  // 바뀐 일정은 이미 있는 기록과 겹쳐도 읽어야 하니 겹침 검사 없이 읽는다 (새 팀은 만들지 않는다)
  const reread = parseRecordText(changed.map((row) => row.line).join('\n'), { ...options, existing: [] });
  for (const result of reread.rows) {
    const row = changed[result.line - 1];
    if (!row) continue;
    const previous = events[row.key] as FeedEvent;
    events[row.key] = { ...previous, line: row.line };
    if (result.status !== 'ready' || isNewTeamId(result.input.teamId)) continue;
    const own = previous.recordId ? data.records.find((record) => record.id === previous.recordId) : undefined;
    if (previous.recordId && !own) continue; // 앱에서 지웠다
    if (own && own.updatedAt === previous.stamp) {
      updates.push({ key: row.key, recordId: own.id, input: result.input, linked: true });
      continue;
    }
    const fill = fillScore(data.records, result.input, own?.id);
    if (fill) updates.push({ key: row.key, ...fill, linked: fill.recordId === own?.id });
  }

  return { freshLines: fresh.map((row) => row.line), parsed, addKeys, updates, events };
}

/** 일정 줄에서 날짜와 붙여 둔 시간을 뗀 제목 */
function titleOfLine(line: string): string {
  return line
    .replace(/^\d{4}\/\d{1,2}\/\d{1,2}\s*/u, '')
    .replace(/\s*\d{1,2}시간(?:\s*\d{1,2}분)?$|\s*\d{1,4}분$/u, '')
    .trim();
}

/**
 * 예전 규칙으로 하키가 아닌 일정(교회 예배 등)에서 들어온 기록을 찾는다.
 * 지금 규칙으로 하키 일정이 아닌데, 그날 앱이 넣고 손대지 않은 기록이 그 일정 제목을 메모로 갖고 있으면 고른다.
 */
export function staleFeedRecords(feed: Pick<CalendarFeed, 'events'>, data: Pick<AppData, 'teams' | 'records'>): HockeyRecord[] {
  const found = new Map<RecordId, HockeyRecord>();
  for (const [key, event] of Object.entries(feed.events)) {
    const title = titleOfLine(event.line);
    if (!title || isHockeyTitle(title, data.teams)) continue;
    const date = key.slice(key.lastIndexOf('@') + 1);
    if (event.recordId) {
      const own = data.records.find((record) => record.id === event.recordId);
      if (own && own.updatedAt === event.stamp) found.set(own.id, own);
      continue;
    }
    // 복원 화면으로 넣은 기록은 일정과 이어져 있지 않아, 날짜·메모로 찾는다
    const words = title.split(/\s+/u).filter((word) => word.length >= 2 && !/^\d/u.test(word));
    for (const record of data.records) {
      if (record.date !== date || record.createdAt !== record.updatedAt) continue;
      if (words.some((word) => record.memo.includes(word))) found.set(record.id, record);
    }
  }
  return [...found.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

export function feedDue(feed: CalendarFeed, now = Date.now()): boolean {
  const stamp = feed.lastAttempt ?? feed.lastSync;
  if (!stamp) return true;
  const last = Date.parse(stamp);
  return !Number.isFinite(last) || now - last >= FEED_SYNC_INTERVAL_MS;
}

import { MATCH_DEFAULT_MINUTES, UNKNOWN_OPPONENT } from '../../../domain/recordKinds';
import type { AppData, HockeyRecord, RecordId, RecordInput, Team, TeamId } from '../../../domain/types';
import { guessTeamInput, isUndecidedTeamName, UNDECIDED_TEAM_NAME } from '../../../domain/teamGuess';
import { compactKey } from '../../../domain/teamDirectory';
import type { LocalDateKey } from '../../../utils/localDate';
import { nameKey } from '../../../utils/text';
import { calendarToLines, isHockeyTitle, type CalendarRow } from './calendarImport';
import { CALENDAR_HOCKEY, excludeReason, spaceOut, tournamentOf } from './hockeyWords';
import { convertInput } from './importDecisions';
import { isNewTeamId, namePattern, NEW_TEAM_PREFIX, parseRecordText, type ImportParseResult } from './parseRecordText';

/**
 * 캘린더 자동 연결: 구글·아이폰 캘린더의 구독 주소(iCal)를 한 번 넣어 두면,
 * 앱을 열 때마다 지난 하키 일정 중 아직 안 가져온 것만 기록으로 넣는다.
 * (캘린더 → 앱 한 방향. 캘린더만 고치면 된다)
 *
 * 다른 사이트의 캘린더 파일은 브라우저가 바로 읽지 못해서, 서버 함수(supabase/functions/hockey-calendar)가 대신 받아 준다.
 */

/** 웹앱 빌드에서만 켜진다 (Claude 링크·개발 화면에는 받아 줄 서버가 없다) */
export const CALENDAR_PROXY = import.meta.env.VITE_CALENDAR_PROXY ?? '';
export const CALENDAR_FEED_ENABLED = CALENDAR_PROXY !== '';
/** 서버 함수(Supabase) 문지기에게 보여 주는 공개 키. 없으면 보내지 않는다 */
const CALENDAR_KEY = import.meta.env.VITE_CALENDAR_KEY ?? '';
const KEY_HEADERS: Record<string, string> = CALENDAR_KEY ? { authorization: `Bearer ${CALENDAR_KEY}`, apikey: CALENDAR_KEY } : {};

const STORAGE_KEY = 'hockey-journal:calendar-feed';
/** 앱으로 돌아올 때는 이 간격보다 자주 받아 오지 않는다 (앱을 새로 열 때는 늘 받아 온다) */
export const FEED_SYNC_INTERVAL_MS = 60 * 1000;
/** 앱을 켜 둔 동안 다시 받아 오는 간격 */
export const FEED_POLL_MS = 5 * 60 * 1000;
const MAX_SEEN = 5000;

export interface CalendarFeed {
  /** 구독 주소, 네이버는 'naver:아이디' */
  url: string;
  /** 네이버 애플리케이션 비밀번호 (이 기기에만 둔다) */
  password?: string;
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
  /** 이 날짜부터의 일정만 저절로 넣는다 ('지난 일정은 빼고 앞으로만'으로 연결했을 때) */
  from?: LocalDateKey | null;
  /** 자동으로 넣지 않은 하키 의심 일정 (빠진 일정 목록) */
  missed?: MissedEvent[];
}

export interface FeedEvent {
  line: string;
  /** 이 일정으로 앱이 만든 기록 */
  recordId?: RecordId;
  /** 그 기록을 앱이 마지막으로 쓴 때 (updatedAt). 다르면 사용자가 앱에서 고친 것 */
  stamp?: string;
  /** 빠진 일정 목록에서 사람이 직접 넣은 일정 (캘린더 제목이 바뀌어도 기록은 그대로 둔다) */
  manual?: boolean;
  /** 빠진 일정 목록에서 뺀 일정 (다시 보이지 않는다) */
  dismissed?: boolean;
}

/** 자동으로 넣지 않은 하키 의심 일정: 날짜·원래 제목·뺀 이유. 사람이 팀을 골라 넣거나 뺀다 */
export interface MissedEvent {
  key: string;
  date: LocalDateKey;
  /** 캘린더 제목 그대로 */
  title: string;
  /** 시작 시각 'HH:MM' */
  time?: string;
  /** 일정 길이(분) */
  minutes?: number;
  reason: string;
  /** 앱이 짐작한 팀 (등록한 팀) */
  teamId: TeamId | null;
  kind: 'training' | 'match';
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

/** 네이버 캘린더는 구독 주소가 없어 아이디 + 애플리케이션 비밀번호(CalDAV)로 받는다 */
const NAVER_FEED = 'naver:';
export const isNaverFeed = (url: string) => url.startsWith(NAVER_FEED);

export function normalizeNaverId(raw: string): { ok: true; url: string } | { ok: false; error: string } {
  const id = raw.trim().replace(/@naver\.com$/i, '');
  if (!id) return { ok: false, error: '네이버 아이디를 넣어 주세요.' };
  if (!/^[a-z0-9_-]{1,40}$/i.test(id)) return { ok: false, error: '네이버 아이디 모양이 아니에요.' };
  return { ok: true, url: `${NAVER_FEED}${id.toLowerCase()}` };
}

export function readFeed(): CalendarFeed | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<CalendarFeed>;
    if (typeof value.url !== 'string' || !value.url) return null;
    return {
      url: value.url,
      ...(typeof value.password === 'string' && value.password ? { password: value.password } : {}),
      lastSync: typeof value.lastSync === 'string' ? value.lastSync : null,
      lastAttempt: typeof value.lastAttempt === 'string' ? value.lastAttempt : null,
      lastError: typeof value.lastError === 'string' ? value.lastError : null,
      seen: Array.isArray(value.seen) ? value.seen.filter((line): line is string => typeof line === 'string') : [],
      events: readEvents(value.events),
      from: typeof value.from === 'string' ? (value.from as LocalDateKey) : null,
      missed: readMissed(value.missed),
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
    out[key] = {
      line: item.line,
      ...(typeof item.recordId === 'string' ? { recordId: item.recordId } : {}),
      ...(typeof item.stamp === 'string' ? { stamp: item.stamp } : {}),
      ...(item.manual === true ? { manual: true } : {}),
      ...(item.dismissed === true ? { dismissed: true } : {}),
    };
  }
  return out;
}

function readMissed(raw: unknown): MissedEvent[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((value): MissedEvent[] => {
    if (!value || typeof value !== 'object') return [];
    const item = value as Partial<MissedEvent>;
    if (typeof item.key !== 'string' || typeof item.date !== 'string' || typeof item.title !== 'string' || typeof item.reason !== 'string') return [];
    return [
      {
        key: item.key,
        date: item.date as LocalDateKey,
        title: item.title,
        reason: item.reason,
        teamId: typeof item.teamId === 'string' ? item.teamId : null,
        kind: item.kind === 'match' ? 'match' : 'training',
        ...(typeof item.time === 'string' ? { time: item.time } : {}),
        ...(typeof item.minutes === 'number' ? { minutes: item.minutes } : {}),
      },
    ];
  });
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

/** 캘린더 파일을 받아 온다 (서버 함수를 거쳐) */
export async function fetchFeedText(url: string, password?: string, fetcher: typeof fetch = fetch): Promise<string> {
  if (!CALENDAR_FEED_ENABLED) throw new Error('캘린더 자동 연결은 홈 화면 웹앱에서만 돼요.');
  let response: Response;
  try {
    response = isNaverFeed(url)
      ? await fetcher(CALENDAR_PROXY, {
          method: 'POST',
          cache: 'no-store',
          headers: { ...KEY_HEADERS, 'content-type': 'application/json' },
          body: JSON.stringify({ provider: 'naver', id: url.slice(NAVER_FEED.length), password: password ?? '' }),
        })
      : await fetcher(`${CALENDAR_PROXY}?url=${encodeURIComponent(url)}`, { cache: 'no-store', headers: KEY_HEADERS });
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
  /** 자동으로 넣지 않은 하키 의심 일정 */
  missed: MissedEvent[];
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

const DUPLICATE_REASON = '같은 날 같은 팀 기록이 있어서 뺐어요';
const DOUBT_REASON = '하키인지 애매해요';

/** 제목에서 짐작한 내 팀 (팀 이름 → 대회의 팀) */
function guessTeamId(title: string, teams: readonly Team[]): TeamId | null {
  const own = teams.find((team) => namePattern(team.name, '(?:\\s*팀)?').test(title));
  if (own) return own.id;
  const cup = tournamentOf(title);
  if (cup?.team) return teams.find((team) => compactKey(team.name) === compactKey(cup.team as string))?.id ?? null;
  return null;
}

function guessKind(title: string): 'training' | 'match' {
  const cup = tournamentOf(title);
  if (cup) return cup.kind === 'match' || /경기|게임|시합|vs/iu.test(title) ? 'match' : 'training';
  return /경기|게임|시합|친선전|(?:^|\s)vs\.?(?:\s|$)|(?<![\d:])(?:1[0-5]|\d)\s*[:대]\s*(?:1[0-5]|\d)(?![\d:])/iu.test(title) ? 'match' : 'training';
}

/**
 * 캘린더와 앱을 맞춘다.
 * - 처음 본 일정: 기록으로 넣는다 (팀 이름 없는 하키 일정은 팀 미정, 처음 보는 팀은 새 팀).
 *   앱에 같은 날·팀·종류 기록이 있으면(캘린더와 이어지지 않은 것) 하나씩 짝지어 겹치는 만큼만 뺀다.
 * - 제목이 바뀐 일정(예: 점수를 나중에 적음): 앱이 만든 기록을 사용자가 고치지 않았으면 새 제목대로 고친다.
 *   사용자가 고쳤거나 앱에 원래 있던 기록이면 비어 있는 점수만 채운다.
 * - 앱에서 지운 기록은 다시 넣지 않는다.
 * - 넣지 않은 하키 의심 일정(애매한 일정, 하키 말이 있는데 빼는 말이 있는 일정, 같은 날 기록이 있어 뺀 일정)은
 *   빠진 일정 목록으로 돌려준다. 이미 기록이 있으면(같은 날·같은 팀) 목록에 올리지 않는다.
 */
export function planFeedSync(
  text: string,
  data: Pick<AppData, 'teams' | 'records'>,
  feed: Pick<CalendarFeed, 'seen' | 'events'> & { from?: LocalDateKey | null },
  today: LocalDateKey,
): FeedSyncPlan {
  const from = feed.from ?? null;
  const inRange = (date: LocalDateKey) => !from || date >= from;
  const calendar = calendarToLines([{ name: '연결된 캘린더', text }], { teams: data.teams, today });
  const rows = calendar.rows.filter((row) => !row.doubtful && inRange(row.date));
  // 예전 줄은 시간(1시간 30분)이 붙어 있었다: 시간을 떼고 견준다
  const legacy = new Set(feed.seen.map(withoutTime));
  const events: Record<string, FeedEvent> = { ...feed.events };
  const fresh: CalendarRow[] = [];
  const changed: CalendarRow[] = [];
  /** 본 적 있는데 기록과 이어지지 않은 일정 (같은 날 기록이 있어 뺐거나, 복원 화면으로 넣었거나, 지난 일정을 뺐거나) */
  const unlinkedSeen: CalendarRow[] = [];
  for (const row of rows) {
    const previous = events[row.key];
    if (previous) {
      // 시간만 달라진 줄(예전 규칙의 1시간 30분)은 기록을 건드리지 않고 줄만 바꿔 둔다
      if (withoutTime(previous.line) === withoutTime(row.line)) {
        if (previous.line !== row.line) events[row.key] = { ...previous, line: row.line };
      } else changed.push(row);
      if (!previous.recordId && !previous.dismissed) unlinkedSeen.push(row);
    } else if (legacy.has(withoutTime(row.line))) {
      events[row.key] = { line: row.line };
      unlinkedSeen.push(row);
    } else if (!fresh.some((item) => item.key === row.key)) {
      fresh.push(row);
    }
  }

  // 캘린더와 이어진 기록은 그 일정의 것이라, 겹침은 이어지지 않은 기록(손으로 쓴 기록·복원으로 넣은 기록)과만 본다
  const linkedIds = new Set(Object.values(events).flatMap((event) => (event.recordId ? [event.recordId] : [])));
  const unlinked = data.records.filter((record) => !linkedIds.has(record.id));
  // 캘린더 일정이 곧 경기 일정이라, 점수가 적힌 경기도 그대로 넣는다
  const options = { teams: data.teams, today, fallbackTeam: 'undecided' as const, unknownTeams: 'create' as const, scoreNeedsMatch: false };
  const parsed = parseRecordText(fresh.map((row) => row.line).join('\n'), { ...options, existing: unlinked });
  const addKeys: string[] = [];
  const updates: FeedUpdate[] = [];
  for (const result of parsed.rows) {
    const row = fresh[result.line - 1];
    if (!row) continue;
    events[row.key] = { line: row.line };
    // 그날 손으로 적어 둔 경기에 캘린더 점수·상대를 넣는다 (새 기록이 아니다)
    if (result.status === 'ready' && result.update) {
      unlinkedSeen.push(row);
      updates.push({ key: row.key, recordId: result.update.recordId, input: result.input, linked: false });
    } else if (result.status === 'ready') addKeys.push(row.key);
    else if (result.status === 'skipped' && result.input) {
      unlinkedSeen.push(row);
      const fill = fillScore(unlinked, result.input);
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
    // 빠진 일정 목록에서 사람이 고른 기록은 그대로 둔다
    if (previous.manual || result.status !== 'ready' || isNewTeamId(result.input.teamId)) continue;
    const own = previous.recordId ? data.records.find((record) => record.id === previous.recordId) : undefined;
    if (previous.recordId && !own) continue; // 앱에서 지웠다
    if (own && own.updatedAt === previous.stamp) {
      updates.push({ key: row.key, recordId: own.id, input: result.input, linked: true });
      continue;
    }
    const fill = fillScore(data.records, result.input, own?.id);
    if (fill) updates.push({ key: row.key, ...fill, linked: fill.recordId === own?.id });
  }

  // ---------- 팀 미정 줄이기 ----------
  // 예전 규칙으로 팀 미정이 된 기록('퀸즈하키'·'강릉 하키')을, 이제 팀이 읽히면 그 팀으로 옮긴다.
  // 앱이 넣고 아무도 고치지 않은 기록만 (팀만 바꾸고 시간·메모는 그대로)
  const undecidedIds = new Set(data.teams.filter((team) => isUndecidedTeamName(team.name)).map((team) => team.id));
  if (undecidedIds.size > 0) {
    const touched = new Set(updates.map((update) => update.recordId));
    const seenRows = rows.filter((row) => events[row.key] && !events[row.key]?.dismissed && !fresh.includes(row));
    const reading = parseRecordText(seenRows.map((row) => row.line).join('\n'), { ...options, existing: [], unknownTeams: 'undecided' });
    for (const result of reading.rows) {
      const row = seenRows[result.line - 1];
      if (!row || result.status !== 'ready' || undecidedIds.has(result.input.teamId) || isNewTeamId(result.input.teamId)) continue;
      const event = events[row.key] as FeedEvent;
      const { date, kind, teamId } = result.input;
      const own = event.recordId ? data.records.find((record) => record.id === event.recordId) : undefined;
      const target = event.recordId
        ? own && own.updatedAt === event.stamp && !event.manual ? own : undefined
        : unlinked.find((record) => record.date === date && record.kind === kind && undecidedIds.has(record.teamId) && record.createdAt === record.updatedAt && !touched.has(record.id));
      if (!target || !undecidedIds.has(target.teamId) || target.kind !== kind || touched.has(target.id)) continue;
      touched.add(target.id);
      updates.push({ key: row.key, recordId: target.id, input: { ...inputOf(target), teamId }, linked: Boolean(event.recordId) });
    }
  }

  // ---------- 빠진 일정 ----------
  // 이어지지 않은 기록을 날짜별로 두고, 일정 하나가 기록 하나를 차지한다
  const pool = new Map<LocalDateKey, HockeyRecord[]>();
  for (const record of unlinked) pool.set(record.date, [...(pool.get(record.date) ?? []), record]);
  const claim = (date: LocalDateKey, teamId: TeamId | null, kind: 'training' | 'match' | null): boolean => {
    const list = pool.get(date);
    const index = list?.findIndex((record) => (teamId === null || record.teamId === teamId) && (kind === null || record.kind === kind)) ?? -1;
    if (!list || index < 0) return false;
    list.splice(index, 1);
    return true;
  };
  const missed: MissedEvent[] = [];
  const wanted = (key: string) => !events[key]?.recordId && !events[key]?.dismissed;

  // 1) 본 적 있는 하키 일정: 같은 날·팀·종류 기록과 짝지어지면 그대로, 기록은 있는데 다른 일정이 이미 차지했으면 빠진 일정
  const seenRead = parseRecordText(unlinkedSeen.map((row) => row.line).join('\n'), { ...options, existing: [] });
  for (const result of seenRead.rows) {
    const row = unlinkedSeen[result.line - 1];
    if (!row || result.status !== 'ready' || !wanted(row.key)) continue;
    const { date, teamId, kind } = result.input;
    if (claim(date, teamId, kind)) continue;
    if (!unlinked.some((record) => record.date === date && record.teamId === teamId && record.kind === kind)) continue;
    missed.push({ key: row.key, date, title: row.title, ...(row.time ? { time: row.time } : {}), ...(row.minutes ? { minutes: row.minutes } : {}), reason: DUPLICATE_REASON, teamId: isNewTeamId(teamId) ? null : teamId, kind });
  }
  // 2) 애매한 일정, 3) 빼는 말(회식·직관·장비…) 때문에 뺀 일정은 하키·내 팀·대회 이름이 있을 때만 (체육대회·노래대회는 올리지 않는다)
  //    그날 같은 팀 기록이 이미 있으면 올리지 않는다
  for (const row of [...calendar.rows.filter((item) => item.doubtful), ...calendar.excluded]) {
    if (!inRange(row.date) || !wanted(row.key)) continue;
    const teamId = guessTeamId(row.title, data.teams);
    const word = excludeReason(row.title);
    if (word && !CALENDAR_HOCKEY.test(spaceOut(row.title)) && !teamId && !tournamentOf(row.title)) continue;
    if (claim(row.date, teamId, null)) continue;
    const reason = word ? `‘${word}’ 때문에 뺐어요` : DOUBT_REASON;
    missed.push({ key: row.key, date: row.date, title: row.title, ...(row.time ? { time: row.time } : {}), ...(row.minutes ? { minutes: row.minutes } : {}), reason, teamId, kind: guessKind(row.title) });
  }
  missed.sort((a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : (a.time ?? '') > (b.time ?? '') ? -1 : 1));

  return { freshLines: fresh.map((row) => row.line), parsed, addKeys, updates, events, missed };
}

/** 빠진 일정을 넣을 때 고르는 팀: 등록한 팀 id 또는 '팀 미정' */
export const UNDECIDED_CHOICE = 'undecided';

/**
 * 빠진 일정 하나를 기록으로 만든다. 고른 팀·종류로, 훈련은 그 팀 기본 시간(팀 미정이면 캘린더 일정 길이), 경기는 1시간.
 * 팀 미정 팀이 아직 없으면 같이 만든다.
 */
export function missedRecordInput(item: MissedEvent, kind: 'training' | 'match', teamChoice: TeamId | typeof UNDECIDED_CHOICE, data: Pick<AppData, 'teams'>): { input: RecordInput; newTeam: Team | null } {
  let team = teamChoice === UNDECIDED_CHOICE ? data.teams.find((candidate) => isUndecidedTeamName(candidate.name)) : data.teams.find((candidate) => candidate.id === teamChoice);
  let newTeam: Team | null = null;
  if (!team) {
    const fallbackMinutes = item.minutes ?? 90;
    newTeam = { id: `${NEW_TEAM_PREFIX}${nameKey(UNDECIDED_TEAM_NAME)}`, ...guessTeamInput(UNDECIDED_TEAM_NAME, data.teams, fallbackMinutes), active: true, createdAt: '' };
    team = newTeam;
  }
  const undecided = isUndecidedTeamName(team.name);
  const trainingMinutes = undecided ? (item.minutes ?? team.defaultMinutes) : team.defaultMinutes;
  const [y, m, d] = item.date.split('-').map(Number);
  // 제목을 그대로 읽어 상대 팀·점수·훈련 항목을 가져온다 (못 읽으면 제목을 메모로)
  const read = parseRecordText(`${y}/${m}/${d} ${item.title}`, { teams: data.teams, existing: [], today: item.date, fallbackTeam: team, unknownTeams: 'undecided', scoreNeedsMatch: false });
  const row = read.rows[0];
  let input: RecordInput;
  if (row && row.status === 'ready') input = convertInput({ ...row.input, teamId: team.id }, kind, team.defaultMinutes);
  else
    input =
      kind === 'match'
        ? { kind: 'match', date: item.date, teamId: team.id, totalMinutes: MATCH_DEFAULT_MINUTES, memo: item.title, opponentName: UNKNOWN_OPPONENT, myScore: null, opponentScore: null }
        : { kind: 'training', date: item.date, teamId: team.id, totalMinutes: trainingMinutes, memo: item.title, skillMinutes: {} };
  input = { ...input, teamId: team.id, totalMinutes: kind === 'match' ? MATCH_DEFAULT_MINUTES : trainingMinutes };
  return { input, newTeam };
}

/** 일정 줄 끝에 붙여 둔 시간(1시간 30분·95분)을 뗀 줄 */
function withoutTime(line: string): string {
  return line.replace(/\s*\d{1,2}시간(?:\s*\d{1,2}분)?$|\s*\d{1,4}분$/u, '').trim();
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
    // 빠진 일정 목록에서 사람이 고른 일정은 건드리지 않는다
    if (event.manual || event.dismissed) continue;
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

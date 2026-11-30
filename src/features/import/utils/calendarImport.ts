import type { Team } from '../../../domain/types';
import { daysInMonth, pad2, type LocalDateKey } from '../../../utils/localDate';
import { MATCH_DEFAULT_MINUTES } from '../../../domain/recordKinds';
import { looksLikeMatch, namePattern } from './parseRecordText';
import { isZip, unzip } from './unzip';

/**
 * 구글 캘린더(또는 다른 달력 앱)에서 내보낸 .ics / .zip을 읽어,
 * 하키 일정만 '이전 기록 복원' 붙여 넣기 줄(예: 2025/3/1 블랙핑크 훈련 90분)로 바꾼다.
 * 줄로 바꿔 두면 미리보기·팀 확인·겹침 확인을 붙여 넣기와 똑같이 쓰고, 사람이 고칠 수도 있다.
 *
 * - 종일 일정은 팀 기본 시간, 시간이 있는 일정은 시작~끝 시간
 * - 반복 일정(매일·매주·매월·매년, 간격·횟수·끝 날짜·요일, 빠진 날짜·바뀐 날짜)은 오늘까지 날짜별로 펼친다
 * - 등록된 팀 이름이 있거나, '하키'·'아이스하키'가 있거나, 팀 이름과 같은 캘린더의 일정만 고른다
 * - 제목에 팀 이름이 없으면 캘린더 이름의 팀을 붙인다 (그것도 없으면 붙여 넣기 화면에서 고른 팀으로 들어간다)
 * - 취소된 일정, 아직 안 온 일정은 뺀다
 */

export interface CalendarFile {
  name: string;
  text: string;
}

interface DateTimeValue {
  date: LocalDateKey;
  /** 시각을 분으로 나타낸 절대 값 (시간 계산용). 종일 일정은 null */
  instant: number | null;
  allDay: boolean;
}

interface IcsEvent {
  uid: string;
  summary: string;
  status: string;
  start: DateTimeValue;
  end: DateTimeValue | null;
  durationMinutes: number | null;
  rrule: Record<string, string> | null;
  exdates: Set<LocalDateKey>;
  recurrenceId: LocalDateKey | null;
}

interface ParsedCalendar {
  calendarName: string;
  events: IcsEvent[];
}

/** 캘린더에서 가져온 훈련의 시간 (일정 길이와 상관없이) */
export const CALENDAR_TRAINING_TIME = '1시간 30분';

/** 캘린더 일정 하나(반복이면 그날 하나)를 한 줄로 */
export interface CalendarRow {
  date: LocalDateKey;
  line: string;
  /** 같은 일정을 알아보는 열쇠 (UID@날짜): 제목을 고치면 줄은 바뀌어도 열쇠는 같다 */
  key: string;
}

export interface CalendarLinesResult {
  text: string;
  rows: CalendarRow[];
  /** 하키 일정으로 골라낸 날짜 수 */
  picked: number;
  /** 하키와 상관없거나 취소된 일정 수 */
  ignored: number;
  /** 아직 오지 않은 반복·일정이라 뺀 수 */
  future: number;
  calendars: number;
}

const MAX_OCCURRENCES = 4000;
/** 다른 운동의 경기·대회는 하키로 보지 않는다 */
const OTHER_SPORT = /축구|풋살|야구|농구|배구|테니스|골프|배드민턴|볼링|수영|탁구|마라톤|러닝|요가|필라테스|스키|보드|e스포츠|롤|lol/iu;
/** 하키가 아닌 훈련·경기·대회 (헬스 PT, 예비군 훈련, 교회 일정…) */
const NOT_HOCKEY = /\bPT\b|헬스|크로스핏|예비군|민방위|소방|대피|교회|예배|성경|찬양|기도|수련회|성당|미사|법회/iu;
/**
 * 캘린더에서 하키 일정으로 보는 말. 이 말이나 등록된 팀 이름이 있는 일정만 가져온다.
 * 하키·아이스하키·하키 훈련·하키 게임·한돈배, 그리고 훈련·경기·대회 (다른 운동·교회·예비군 같은 말이 같이 있으면 뺀다)
 */
const CALENDAR_HOCKEY = /하키|hockey|한돈배/iu;
const CALENDAR_GENERIC = /(?:훈련|경기|대회)(?![가-힣])/u;

/** 일정 제목이 하키 일정인지 (팀 이름 또는 정해 둔 말) */
export function isHockeyTitle(title: string, teams: readonly Pick<Team, 'name'>[]): boolean {
  if (teams.some((team) => namePattern(team.name, '(?:\\s*팀)?').test(title))) return true;
  if (CALENDAR_HOCKEY.test(title)) return true;
  return CALENDAR_GENERIC.test(title) && !OTHER_SPORT.test(title) && !NOT_HOCKEY.test(title);
}

// ---------- 파일 ----------

/** 고른 파일(.ics 또는 구글 캘린더 내보내기 .zip)에서 캘린더 글을 꺼낸다 */
export async function readCalendarFiles(name: string, bytes: Uint8Array): Promise<CalendarFile[]> {
  if (isZip(bytes)) {
    const entries = await unzip(bytes, (entry) => entry.toLowerCase().endsWith('.ics'));
    if (entries.length === 0) throw new Error('압축 파일 안에 캘린더(.ics) 파일이 없어요.');
    const decoder = new TextDecoder();
    return entries.map((entry) => ({ name: entry.name, text: decoder.decode(entry.bytes) }));
  }
  const text = new TextDecoder().decode(bytes);
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error('캘린더 파일이 아니에요. 구글 캘린더에서 내보낸 .zip이나 .ics를 골라주세요.');
  return [{ name, text }];
}

// ---------- ICS 읽기 ----------

function unescapeText(value: string): string {
  return value
    .replace(/\\[nN]/g, ' ')
    .replace(/\\([,;\\])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function dateKey(year: number, month: number, day: number): LocalDateKey {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function parseDateTime(params: string, value: string): DateTimeValue | null {
  const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim());
  if (!match) return null;
  const [, y, mo, d, h, mi, , zulu] = match;
  const year = Number(y);
  const month = Number(mo);
  const day = Number(d);
  if (h === undefined || /VALUE=DATE(?!-)/i.test(params)) {
    return { date: dateKey(year, month, day), instant: null, allDay: true };
  }
  const hour = Number(h);
  const minute = Number(mi);
  if (zulu) {
    // UTC 시각 → 이 기기의 날짜
    const local = new Date(Date.UTC(year, month - 1, day, hour, minute));
    return { date: dateKey(local.getFullYear(), local.getMonth() + 1, local.getDate()), instant: local.getTime() / 60000, allDay: false };
  }
  // 시간대가 적힌 시각·떠 있는 시각: 적힌 날짜 그대로 (시간 차이 계산만 같은 기준으로)
  return { date: dateKey(year, month, day), instant: Date.UTC(year, month - 1, day, hour, minute) / 60000, allDay: false };
}

function parseDuration(value: string): number | null {
  const match = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(value.trim());
  if (!match) return null;
  const [, , w, d, h, m] = match;
  return Number(w ?? 0) * 7 * 1440 + Number(d ?? 0) * 1440 + Number(h ?? 0) * 60 + Number(m ?? 0);
}

export function parseIcs(text: string): ParsedCalendar {
  // 줄 이어 붙이기: 공백·탭으로 시작하는 줄은 앞 줄에 이어진다
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const events: IcsEvent[] = [];
  let calendarName = '';
  let current: Partial<IcsEvent> & { exdates?: Set<LocalDateKey> } | null = null;
  let depth = 0;

  for (const line of lines) {
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const head = line.slice(0, colon);
    const value = line.slice(colon + 1);
    const semi = head.indexOf(';');
    const key = (semi < 0 ? head : head.slice(0, semi)).toUpperCase();
    const params = semi < 0 ? '' : head.slice(semi + 1);

    if (key === 'BEGIN') {
      if (value.trim().toUpperCase() === 'VEVENT') {
        current = { exdates: new Set(), summary: '', status: '', uid: '', end: null, durationMinutes: null, rrule: null, recurrenceId: null };
        depth = 0;
      } else if (current) depth += 1; // 알림(VALARM) 등 안쪽 묶음
      continue;
    }
    if (key === 'END') {
      if (value.trim().toUpperCase() === 'VEVENT' && current) {
        if (current.start) events.push(current as IcsEvent);
        current = null;
      } else if (current) depth -= 1;
      continue;
    }
    if (!current) {
      if (key === 'X-WR-CALNAME') calendarName = unescapeText(value);
      continue;
    }
    if (depth > 0) continue;
    switch (key) {
      case 'UID':
        current.uid = value.trim();
        break;
      case 'SUMMARY':
        current.summary = unescapeText(value);
        break;
      case 'STATUS':
        current.status = value.trim().toUpperCase();
        break;
      case 'DTSTART':
        current.start = parseDateTime(params, value) ?? undefined;
        break;
      case 'DTEND':
        current.end = parseDateTime(params, value);
        break;
      case 'DURATION':
        current.durationMinutes = parseDuration(value);
        break;
      case 'RRULE':
        current.rrule = Object.fromEntries(
          value
            .split(';')
            .map((part) => part.split('='))
            .filter((pair): pair is [string, string] => pair.length === 2)
            .map(([name, rule]) => [name.toUpperCase(), rule.toUpperCase()]),
        );
        break;
      case 'EXDATE':
        for (const item of value.split(',')) {
          const parsed = parseDateTime(params, item);
          if (parsed) current.exdates?.add(parsed.date);
        }
        break;
      case 'RECURRENCE-ID':
        current.recurrenceId = parseDateTime(params, value)?.date ?? null;
        break;
      default:
        break;
    }
  }
  return { calendarName, events };
}

// ---------- 반복 일정 펼치기 ----------

const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

function partsOf(key: LocalDateKey): [number, number, number] {
  return key.split('-').map(Number) as [number, number, number];
}

function dayNumber(key: LocalDateKey): number {
  const [y, m, d] = partsOf(key);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

function keyOfDay(day: number): LocalDateKey {
  const date = new Date(day * 86400000);
  return dateKey(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

function weekdayOfDay(day: number): number {
  return new Date(day * 86400000).getUTCDay();
}

/** BYDAY 한 칸 (예: 'MO', '2SU', '-1FR') */
function parseByDay(item: string): { weekday: number; nth: number | null } | null {
  const match = /^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/.exec(item);
  if (!match) return null;
  return { weekday: WEEKDAYS.indexOf(match[2] as string), nth: match[1] ? Number(match[1]) : null };
}

function matchesMonthlyByDay(day: number, rules: { weekday: number; nth: number | null }[]): boolean {
  const key = keyOfDay(day);
  const [y, m, d] = partsOf(key);
  const weekday = weekdayOfDay(day);
  const last = daysInMonth(y, m);
  return rules.some((rule) => {
    if (rule.weekday !== weekday) return false;
    if (rule.nth === null) return true;
    if (rule.nth > 0) return Math.ceil(d / 7) === rule.nth;
    return Math.ceil((last - d + 1) / 7) === -rule.nth;
  });
}

/** 반복 일정의 날짜들 (오늘까지, 최대 MAX_OCCURRENCES) */
export function expandDates(event: IcsEvent, today: LocalDateKey): { dates: LocalDateKey[]; future: number } {
  const startDay = dayNumber(event.start.date);
  const todayDay = dayNumber(today);
  const rule = event.rrule;
  if (!rule) {
    return event.start.date > today ? { dates: [], future: 1 } : { dates: [event.start.date], future: 0 };
  }
  const freq = rule.FREQ ?? 'DAILY';
  const interval = Math.max(1, Number(rule.INTERVAL ?? 1) || 1);
  const count = rule.COUNT ? Number(rule.COUNT) : null;
  const until = rule.UNTIL ? parseDateTime('', rule.UNTIL)?.date ?? null : null;
  const untilDay = until ? dayNumber(until) : Number.POSITIVE_INFINITY;
  const byDay = (rule.BYDAY ?? '').split(',').map(parseByDay).filter((item): item is NonNullable<typeof item> => item !== null);
  const byMonthDay = (rule.BYMONTHDAY ?? '').split(',').filter(Boolean).map(Number);
  const [startYear, startMonth, startDate] = partsOf(event.start.date);
  // 주 시작(월요일) 기준 주 번호
  const weekIndex = (day: number) => Math.floor((day - ((weekdayOfDay(day) + 6) % 7) - (startDay - ((weekdayOfDay(startDay) + 6) % 7))) / 7);

  const dates: LocalDateKey[] = [];
  let produced = 0;
  let future = 0;
  for (let day = startDay; day <= untilDay; day += 1) {
    if (count !== null && produced >= count) break;
    if (day > todayDay) {
      // 앞으로의 반복은 한 번만 세고 멈춘다
      future += 1;
      break;
    }
    const key = keyOfDay(day);
    const [y, m, d] = partsOf(key);
    let hit = false;
    if (freq === 'DAILY') hit = (day - startDay) % interval === 0;
    else if (freq === 'WEEKLY') {
      const weekdays = byDay.length > 0 ? byDay.map((item) => item.weekday) : [weekdayOfDay(startDay)];
      hit = weekIndex(day) % interval === 0 && weekdays.includes(weekdayOfDay(day));
    } else if (freq === 'MONTHLY') {
      const months = (y - startYear) * 12 + (m - startMonth);
      if (months % interval === 0) {
        if (byMonthDay.length > 0) hit = byMonthDay.some((value) => (value > 0 ? value === d : daysInMonth(y, m) + value + 1 === d));
        else if (byDay.length > 0) hit = matchesMonthlyByDay(day, byDay);
        else hit = d === startDate;
      }
    } else if (freq === 'YEARLY') {
      hit = (y - startYear) % interval === 0 && m === startMonth && d === startDate;
    }
    if (!hit) continue;
    produced += 1;
    if (!event.exdates.has(key)) dates.push(key);
    if (dates.length >= MAX_OCCURRENCES) break;
  }
  return { dates, future };
}

// ---------- 하키 일정 → 붙여 넣기 줄 ----------


function slashDate(key: LocalDateKey): string {
  const [y, m, d] = partsOf(key);
  return `${y}/${m}/${d}`;
}

export function calendarToLines(files: readonly CalendarFile[], options: { teams: readonly Team[]; today: LocalDateKey }): CalendarLinesResult {
  const teamPatterns = options.teams.map((team) => ({ team, pattern: namePattern(team.name, '(?:\\s*팀)?') }));
  const findTeam = (text: string) => teamPatterns.find(({ pattern }) => pattern.test(text))?.team ?? null;
  const rows: CalendarRow[] = [];
  let ignored = 0;
  let future = 0;

  for (const file of files) {
    const calendar = parseIcs(file.text);
    const calendarTeam = findTeam(calendar.calendarName || file.name.replace(/\.ics$/i, '').replace(/_.*$/, ''));
    // 반복 일정에서 따로 바뀐 날짜(RECURRENCE-ID)는 원래 반복에서 뺀다
    const moved = new Map<string, Set<LocalDateKey>>();
    for (const event of calendar.events) {
      if (event.recurrenceId) {
        const set = moved.get(event.uid) ?? new Set<LocalDateKey>();
        set.add(event.recurrenceId);
        moved.set(event.uid, set);
      }
    }

    for (const event of calendar.events) {
      if (event.status === 'CANCELLED') {
        ignored += 1;
        continue;
      }
      const summary = event.summary;
      const ownTeam = findTeam(summary);
      // 팀 이름이 없으면 하키·아이스하키·한돈배·훈련·경기·대회가 있는 일정만 (교회 예배·헬스 PT 같은 건 뺀다)
      const hockey = ownTeam !== null || calendarTeam !== null || isHockeyTitle(summary, []);
      if (!hockey) {
        ignored += 1;
        continue;
      }
      // 제목에 팀이 없으면 캘린더 이름의 팀
      const filler = ownTeam ? null : calendarTeam;
      // 일정 길이와 상관없이 훈련은 1시간 30분, 경기는 1시간 (제목에 시간을 적었으면 그대로)
      const hasOwnTime = /\d\s*(?:시간|분)/u.test(summary);
      const fixedTime = hasOwnTime ? undefined : looksLikeMatch(summary) ? `${MATCH_DEFAULT_MINUTES / 60}시간` : CALENDAR_TRAINING_TIME;
      const expanded = expandDates(event, options.today);
      future += expanded.future;
      const skip = event.rrule ? moved.get(event.uid) : undefined;
      for (const date of expanded.dates) {
        if (skip?.has(date)) continue;
        const parts = [slashDate(date), filler?.name, summary || undefined, fixedTime];
        rows.push({ date, line: parts.filter(Boolean).join(' '), key: `${event.uid || summary}@${date}` });
      }
    }
  }

  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { text: rows.map((row) => row.line).join('\n'), rows, picked: rows.length, ignored, future, calendars: files.length };
}

/** 붙여 넣은 글 안의 캘린더(ICS) 내용을 하키 일정 줄로 바꾼다. 캘린더 내용이 없으면 null */
export function convertPastedCalendar(text: string, options: { teams: readonly Team[]; today: LocalDateKey }): { text: string; result: CalendarLinesResult } | null {
  const blocks = text.match(/BEGIN:VCALENDAR[\s\S]*?(?:END:VCALENDAR|$)/gi);
  if (!blocks) return null;
  const result = calendarToLines(
    blocks.map((block, index) => ({ name: `붙여 넣은 캘린더 ${index + 1}`, text: block })),
    options,
  );
  let rest = text;
  for (const block of blocks) rest = rest.replace(block, '');
  const kept = rest
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');
  return { text: [kept, result.text].filter(Boolean).join('\n'), result };
}

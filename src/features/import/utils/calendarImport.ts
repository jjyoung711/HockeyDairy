import type { Team } from '../../../domain/types';
import { daysInMonth, pad2, type LocalDateKey } from '../../../utils/localDate';
import { MATCH_DEFAULT_MINUTES } from '../../../domain/recordKinds';
import { compactKey, isCommonWordTeam, opponentDirectoryNames } from '../../../domain/teamDirectory';
import { TRAINING_SKILLS } from '../../../domain/trainingSkills';
import { looksLikeMatch, namePattern, SCORE_NUMBER, spaceOut } from './parseRecordText';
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
/**
 * 하키 일정 고르기 (캘린더 → 기록). 하키가 아닌 것을 하키로 넣지 않는 쪽을 먼저 지킨다.
 *
 * 1. 빼는 말이 있으면 무조건 뺀다: 다른 운동·다른 하키(필드·롤러·에어), 교회, 보러 가기(직관·중계),
 *    사기·돈(구매·회비), 친목(회식·송년회), 공연·영화 등.
 * 2. 하키·아이스하키·hockey·한돈배가 있으면 하키.
 * 3. 내가 등록한 팀 이름이 있으면, 하키 말(훈련·경기·점수…)이 있거나 나머지가 전부 하키에서 쓰는 말(링크 이름·시간·훈련 항목…)일 때만.
 * 4. 다른 하키팀 이름(목록): 트리걸스처럼 하키팀 이름이 분명하면 이름만 있어도, 볼트·소울·백호·블랙핑크처럼
 *    흔한 낱말이면 하키 말이 같이 있거나 팀 이름이 둘일 때만.
 * 5. 훈련·경기·대회는 제목이 거의 그 말뿐일 때만 ('훈련', '경기 3:2', '대회 결승', '훈련 목동').
 */
const OTHER_SPORT = /축구|풋살|야구|농구|배구|테니스|골프|배드민턴|볼링|수영|탁구|마라톤|러닝|요가|필라테스|스키|보드|e스포츠|롤|lol|쇼트트랙|피겨|컬링|클라이밍|등산|자전거|복싱|주짓수|태권도|유도|검도|필드\s*하키|롤러\s*하키|인라인\s*하키|에어\s*하키|플로어\s*볼|(?:air|field|roller|ball|floor)\s*hockey/iu;
const NOT_HOCKEY = new RegExp(
  [
    // 교회·종교
    '예배|교회|성경|찬양|기도|수련회|성당|미사|법회|구역\\s*모임|큐티',
    // 다른 훈련
    '\\bPT\\b|헬스|크로스핏|예비군|민방위|소방|대피|훈련소|훈련병|입소|면회',
    // 보러 가기
    '직관|관람|중계|시청|응원|보러|보기|티켓|예매|NHL|KHL|AHL',
    // 사기·돈·물건
    '구매|쇼핑|주문|사러|사기|배송|택배|반품|환불|수리|연마|갈기|정산|입금|송금|회비|레슨비|등록비|결제|굿즈|중고|당근|장비|용품',
    // 신청·공지 같은 일
    '신청|등록|모집|공지|마감|투표|접수|단톡|유튜브|영상|픽업|데려다|라이드',
    // 친목
    '회식|뒤풀이|모임|총회|송년회|신년회|생일|파티|결혼|돌잔치|MT|엠티|여행|미팅|만남|데이트|약속|소개팅',
    // 공연·방송
    '콘서트|공연|뮤지컬|영화|전시|팬미팅|컴백|월드\\s*투어|신곡|앨범|다큐|드라마|시즌\\s*\\d|에어쇼|토크쇼',
    // 그 밖
    '미용실|병원|치과|약국|경보|점검|인터뷰|면접|시험|과제|출장|회의|초콜릿|전단지|안경|학원|공룡',
  ].join('|'),
  'iu',
);
const CALENDAR_HOCKEY = /하키|hockey|한돈배/iu;
/** 하키라는 걸 보여 주는 말 (팀 이름과 같이 있을 때) */
const CUE_WORD = /^(?:훈련|경기|대회|시합|연습|연습경기|친선|친선전|친선경기|자체전|청백전|미니게임|레슨|개인레슨|강습|예선|본선|결승|준결승|\d+강|\d+차전|원정|원정경기|홈경기|리그|토너먼트|정기전|정기훈련|스크리미지|드릴|vs\.?)$/iu;
/** 하키에서 같이 적는 말 (링크·시간·때) */
const ALLOWED_WORD = new RegExp(
  `^(?:${[
    '팀|운동|링크|아이스링크|빙상장|빙상|아이스|정기|번개|첫째|둘째|셋째|넷째|매주|격주|새벽|아침|오전|낮|오후|저녁|밤|심야|주말|평일|첫|첫승|승|패|무|홈|어웨이|원정',
    '목동|태릉|잠실|롯데|롯데월드|탄천|의정부|과천|광명|분당|인천|선학|일산|고양|어울림|송도|동탄|수원|안양|성남|평촌|하남|구리|김포|용인|화성|오산|파주',
    '강릉|대구|부산|광주|대전|세종|창원|전주|청주|천안|아산|제주|김해|춘천|원주|고려대|연세대|광운대|한양대|서울대|성균관대',
    // 시간·날짜·점수
    '[\\d:：~\\-.]+|\\d+(?:시|시간|분|부|회|차|번째)|\\d+시\\d+분|오전\\d+시|오후\\d+시|[월화수목금토일](?:요일)?|[월화수목금토일]요',
  ].join('|')})$`,
  'iu',
);
/** 훈련 항목 이름 ('퍽 핸들링'·'퍽핸들링' 모두) */
const SKILL_TEXT = new RegExp(
  TRAINING_SKILLS.filter((skill) => skill.id !== 'other')
    .map((skill) => [...skill.label.replace(/\s+/gu, '')].join('\\s*'))
    .join('|'),
  'gu',
);
/** 하키에서만 쓰는 훈련 항목 (팀 이름 옆에 있으면 하키): '퀸즈 퍽 핸들링' */
const HOCKEY_SKILL = /퍽\s*핸들링|슈팅|골리|페이스\s*오프|보드\s*플레이|포지셔닝|백\s*스케이팅|(?:인|아웃)사이드\s*엣지|모학/u;
/** 하키 말만 있는 제목이 되게 하는 말 ('훈련', '경기 3:2') */
const GENERIC_TRIGGER = /^(?:훈련|경기|대회|시합|연습경기|친선전|친선경기|자체전|청백전|정기전|정기훈련)$/u;

/** 시각(19:00·21:30)이 아닌 점수 (3:0, 2:10) */
const SCORE_ANY = new RegExp(`(?<![\\d:])(${SCORE_NUMBER})\\s*(?::|：|대)\\s*(${SCORE_NUMBER})(?![\\d:])(?!\\s*(?:레슨|강습|코칭|수업|과외|훈련|상담|면담|피티|PT))`, 'giu');
function hasScore(text: string): boolean {
  // 0으로 시작하는 두 자리(9:00·09:30)는 시각이라 점수가 아니다. 19:30처럼 시각으로 흔한 모양도 하키를 가리는 데는 쓰지 않는다
  for (const match of text.matchAll(SCORE_ANY)) {
    const left = Number(match[1]);
    const right = match[2] ?? '';
    const looksLikeClock = right.length === 2 && ['00', '10', '15', '20', '30', '40', '45', '50'].includes(right) && left >= 5 && left <= 23;
    if (!looksLikeClock && left <= 30 && Number(right) <= 30) return true;
  }
  return false;
}

function wordsOf(text: string): string[] {
  return text.split(/[\s,·()[\]/|!?~]+/u).filter(Boolean);
}

function isAllowedWord(word: string): boolean {
  return CUE_WORD.test(word) || ALLOWED_WORD.test(word);
}

/** 하키와 상관없는 일정인지 (어디서 왔든 무조건 뺀다) */
/** 가족의 하키 (아들 하키 훈련 등): 내 기록이 아니다 */
const FAMILY_WORD = /^(?:아들|딸|아이|애들|조카|동생|남편|아내|와이프|애기|아기)(?:이|의|네|랑|과|와|이랑)?$/u;

export function excludedTitle(rawTitle: string): boolean {
  const title = spaceOut(rawTitle);
  return OTHER_SPORT.test(title) || NOT_HOCKEY.test(title) || wordsOf(title).some((word) => FAMILY_WORD.test(word));
}

/** 훈련으로 보는 말: 훈련·연습·레슨·강습과 훈련 항목 이름 ('퀸즈 스케이팅'은 경기가 아니다) */
const TRAINING_WORD = new RegExp(
  ['훈련', '연습', '레슨', '강습', ...TRAINING_SKILLS.filter((skill) => skill.id !== 'other').map((skill) => skill.label)].map((word) => [...word.replace(/\s+/gu, '')].join('\\s*')).join('|'),
  'u',
);
const SCORE_TEXT = new RegExp(`(^|[^\\d])(${SCORE_NUMBER}\\s*(?::|：|대)\\s*${SCORE_NUMBER})(?!\\d)`, 'u');

interface NameHit {
  text: string;
  start: number;
  end: number;
}

function findName(text: string, name: string, suffix = ''): NameHit | null {
  const match = namePattern(name, suffix).exec(text);
  if (!match) return null;
  const start = match.index + (match[1] ?? '').length;
  const end = start + (match[2] ?? '').length;
  return { text: text.slice(start, end), start, end };
}

/** 제목에 있는 하키팀 목록 이름 (긴 이름부터 찾고, 겹치면 뺀다), 앞에 나온 순서대로 */
function directoryHits(text: string, names: readonly string[]): NameHit[] {
  const hits: NameHit[] = [];
  for (const name of names) {
    const found = findName(text, name);
    // 띄어쓰기를 다르게 적었어도 목록의 이름으로 ('부산블루윙스' → '부산 블루윙스')
    const hit = found && compactKey(found.text) === compactKey(name) ? { ...found, text: name } : found;
    if (hit && !hits.some((other) => hit.start < other.end && other.start < hit.end)) hits.push(hit);
  }
  return hits.sort((a, b) => a.start - b.start);
}

/** 일정 제목이 하키 일정인지. 띄어쓰기는 상관없다. (규칙은 위 설명) */
export function isHockeyTitle(rawTitle: string, teams: readonly Pick<Team, 'name'>[]): boolean {
  const title = spaceOut(rawTitle).trim();
  if (!title || excludedTitle(title)) return false;
  if (CALENDAR_HOCKEY.test(title)) return true;

  // 팀 이름을 떼고 남은 낱말로 판단한다
  const own = teams.map((team) => findName(title, team.name, '(?:\\s*팀)?')).filter((hit): hit is NameHit => hit !== null);
  const others = directoryHits(title, opponentDirectoryNames(teams.map((team) => team.name))).filter((hit) => !own.some((mine) => hit.start < mine.end && mine.start < hit.end));
  let rest = title;
  for (const hit of [...own, ...others].sort((a, b) => b.start - a.start)) rest = `${rest.slice(0, hit.start)} ${rest.slice(hit.end)}`;
  // 훈련 항목 이름도 하키에서 쓰는 말
  const words = wordsOf(rest.replace(SKILL_TEXT, ' '));
  // 숫자:숫자만으로는 하키라고 하지 않는다: 점수는 팀 이름이 분명할 때만 하키 말로 친다
  const wordCue = words.some((word) => CUE_WORD.test(word)) || HOCKEY_SKILL.test(rest) || /(^|[\s(])vs\.?(?=\s|$)/iu.test(title);
  const cue = wordCue || hasScore(title);
  const allAllowed = words.every(isAllowedWord);

  // '블랙핑크 게임'처럼 내 팀 이름 옆의 '게임'은 하키 경기
  if (own.length > 0) return cue || allAllowed || words.includes('게임');
  if (others.length >= 2) return allAllowed || cue;
  // 볼트·소울처럼 흔한 낱말 팀 이름은 점수만 있어도 안 되고 경기·훈련·vs 같은 말이 있어야 한다
  if (others.length === 1) return isCommonWordTeam((others[0] as NameHit).text) ? wordCue : cue || allAllowed;
  return words.some((word) => GENERIC_TRIGGER.test(word)) && allAllowed;
}

/**
 * 제목에 내 팀이 아닌 하키팀 이름이 있으면 경기로: '내 팀 경기 vs 상대 점수 나머지'로 다시 적어 상대·점수를 정확히 읽게 한다.
 * 내 팀이 안 보이고 하키팀 이름이 둘이면 앞이 내 팀, 뒤가 상대. 하나면 상대 (내 팀은 팀 미정).
 * '트리걸스 훈련'처럼 훈련·연습이라고만 적었거나, 'A vs B'로 직접 적었으면 다시 적지 않는다.
 */
function matchTitle(summary: string, teams: readonly Team[], ownTeam: Team | null, hasFiller: boolean): string | null {
  if (TRAINING_WORD.test(summary) && !looksLikeMatch(summary)) return null;
  // 'A vs B'라고 직접 적었으면 그대로 읽는다 (vs 앞이 내 팀, 뒤가 상대)
  if (/(^|[\s(])vs\.?(?=\s|$)/iu.test(summary)) return null;
  const opponents = directoryHits(summary, opponentDirectoryNames(teams.map((team) => team.name)));
  if (opponents.length === 0) return null;
  const mine = ownTeam ? findName(summary, ownTeam.name, '(?:\\s*팀)?') : null;
  let own: NameHit | null = mine;
  let opponent = opponents[0] as NameHit;
  if (!mine && !hasFiller && opponents.length >= 2) {
    own = opponents[0] as NameHit;
    opponent = opponents[1] as NameHit;
  }
  let rest = summary;
  for (const hit of [own, opponent].filter((item): item is NameHit => item !== null).sort((a, b) => b.start - a.start)) {
    rest = `${rest.slice(0, hit.start)} ${rest.slice(hit.end)}`;
  }
  const score = SCORE_TEXT.exec(rest);
  if (score) rest = `${rest.slice(0, score.index + (score[1] ?? '').length)} ${rest.slice(score.index + score[0].length)}`;
  rest = rest.replace(/(^|\s)(?:vs\.?|경기)(?=\s|$)/giu, ' ').replace(/\s+/gu, ' ').trim();
  return [own?.text, '경기 vs', opponent.text, score?.[2], rest || undefined].filter(Boolean).join(' ');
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
      // 띄어쓰기 여부와 상관없이 읽도록 붙여 쓴 말을 띄운다 ('블랙핑크경기' → '블랙핑크 경기')
      const summary = spaceOut(event.summary);
      const ownTeam = findTeam(summary);
      // 팀 이름이 없으면 하키·아이스하키·한돈배·훈련·경기·대회가 있는 일정만 (교회 예배·헬스 PT 같은 건 뺀다)
      // 팀 이름으로 만든 캘린더(예: '블랙핑크' 캘린더)의 일정은 제목 앞에 그 팀 이름이 있는 것처럼 본다
      const hockey = isHockeyTitle(summary, options.teams) || (calendarTeam !== null && isHockeyTitle(`${calendarTeam.name} ${summary}`, options.teams));
      if (!hockey) {
        ignored += 1;
        continue;
      }
      // 제목에 팀이 없으면 캘린더 이름의 팀
      const filler = ownTeam ? null : calendarTeam;
      // 일정 길이와 상관없이 훈련은 1시간 30분, 경기는 1시간 (제목에 시간을 적었으면 그대로)
      // 내 팀이 아닌 하키팀 이름이 있으면 경기로 다시 적는다
      const title = matchTitle(summary, options.teams, ownTeam, filler !== null) ?? summary;
      const hasOwnTime = /\d\s*(?:시간|분)/u.test(title);
      const fixedTime = hasOwnTime ? undefined : looksLikeMatch(title) ? `${MATCH_DEFAULT_MINUTES / 60}시간` : CALENDAR_TRAINING_TIME;
      const expanded = expandDates(event, options.today);
      future += expanded.future;
      const skip = event.rrule ? moved.get(event.uid) : undefined;
      for (const date of expanded.dates) {
        if (skip?.has(date)) continue;
        const parts = [slashDate(date), filler?.name, title || undefined, fixedTime];
        rows.push({ date, line: parts.filter(Boolean).join(' '), key: `${event.uid || event.summary}@${date}` });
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

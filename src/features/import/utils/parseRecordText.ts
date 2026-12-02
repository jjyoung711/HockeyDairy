import { MATCH_DEFAULT_MINUTES, UNKNOWN_OPPONENT } from '../../../domain/recordKinds';
import type { HockeyRecord, RecordId, RecordInput, SkillId, SkillMinutes, Team } from '../../../domain/types';
import { DATA_LIMITS } from '../../../domain/appDataSchema';
import { TRAINING_SKILLS } from '../../../domain/trainingSkills';
import { daysInMonth, isSupportedYear, pad2, type LocalDateKey } from '../../../utils/localDate';
import { findSameName, nameKey, normalizeName } from '../../../utils/text';
import { guessTeamInput, isUndecidedTeamName, UNDECIDED_TEAM_NAME } from '../../../domain/teamGuess';
import { canonicalTeamName, opponentDirectoryNames, shortNamesOf } from '../../../domain/teamDirectory';
import { personalFields } from '../../../domain/appDataSchema';
import { CALENDAR_HOCKEY, excludedTitle, genericOnly, isAllowedWord, SCORE_NUMBER, spaceOut, tournamentOf, watchingOnly, wordsOf } from './hockeyWords';

export { SCORE_NUMBER, spaceOut } from './hockeyWords';

/**
 * 붙여 넣은 글을 한 줄에 기록 하나로 읽는다. (퀴즐렛 단어장 붙여 넣기처럼 너그럽게)
 *
 *   2026/11/1 블랙핑크
 *   2026.11.3 퀸즈 1시간 30분 슈팅 스탑 메모
 *   26-11-8 블랙핑크 경기 레드윙즈 3:2
 *   11월 9일 볼트          ← 연도가 없으면 위 줄의 연도, 그것도 없으면 올해(미래면 작년)
 *
 * - 날짜와 팀 이름은 꼭 있어야 하고, 팀은 이미 등록된 팀만 받는다.
 * - 시간을 안 적으면 팀 기본 시간.
 * - '경기·게임·시합·vs·○○배'가 있으면 경기, 아니면 훈련. (대회는 하키 말이 아니다)
 * - 훈련 항목 이름은 체크(0분)로, 나머지 글은 메모로.
 * - 레이디스컵·동천리그(블랙핑크)·비어리그·한돈배(퀸즈)·아이스박스 대회(팀 미정)는 팀 이름이 없어도 그 팀 경기, 목동하키는 퀸즈 훈련.
 * - 앱에 이미 있는 같은 날·팀·종류 기록과는 하나씩 짝지어 겹치는 만큼만 건너뛴다 (같은 날 두 번 운동했으면 둘 다 넣는다).
 * 오래된 브라우저를 위해 뒤쪽 확인(lookbehind) 정규식은 쓰지 않는다.
 */

export const IMPORT_MAX_LINES = 3000;

/** 줄 끝에 붙은 '[확인]': 캘린더에서 하키인지 애매해 사람이 골라야 하는 일정 */
export const DOUBT_MARK = '[확인]';

export type ImportRow =
  | {
      status: 'ready';
      line: number;
      text: string;
      input: RecordInput;
      team: Team;
      note: string | null;
      doubtful?: boolean;
      /** 원래 일정 제목 (날짜·시간을 뗀 것) */
      title?: string;
      /** 그날 이미 있는 경기에 점수·상대를 넣는다 (새 기록이 아니라 그 기록을 고친다). input은 고친 뒤 모습 */
      update?: { recordId: RecordId; before: HockeyRecord };
    }
  | {
      status: 'skipped';
      line: number;
      text: string;
      reason: string;
      /** 이미 있는 기록과 겹쳐 건너뛴 줄이 읽힌 내용 */
      input?: RecordInput;
      team?: Team;
      doubtful?: boolean;
      title?: string;
    }
  | {
      status: 'error';
      line: number;
      text: string;
      reason: string;
      doubtful?: boolean;
      /** 날짜는 읽었는데 팀·하키 여부를 몰라 못 넣은 줄: 사람이 훈련·경기로 고르면 넣을 수 있다 */
      review?: { date: LocalDateKey; title: string };
    };

export interface ImportParseResult {
  rows: ImportRow[];
  inputs: RecordInput[];
  readyCount: number;
  skippedCount: number;
  errorCount: number;
  /** 줄 수 제한을 넘어 뒤쪽은 읽지 않았음 */
  truncated: boolean;
  /** 팀 이름이 없어 fallbackTeam으로 넣는 줄 수 */
  fallbackCount: number;
  /** 넣을 때 새로 만들 팀 (id가 NEW_TEAM_PREFIX로 시작, 아직 저장 전) */
  newTeams: Team[];
  /** 등록되지 않은 팀 이름 (처음 나온 순서) */
  unknownNames: string[];
}

/** 아직 저장하지 않은 새 팀 id 앞머리 */
export const NEW_TEAM_PREFIX = 'new:';
export function isNewTeamId(id: string): boolean {
  return id.startsWith(NEW_TEAM_PREFIX);
}

export interface ImportOptions {
  teams: readonly Team[];
  existing: readonly HockeyRecord[];
  today: LocalDateKey;
  /** 팀 이름 없이 '하키'·'아이스하키'만 적힌 줄을 넣을 팀 ('undecided'면 팀 미정) */
  fallbackTeam?: Team | 'undecided' | null;
  /** 등록되지 않은 팀 이름: 새 팀으로 만들기(기본) 또는 팀 미정으로 */
  unknownTeams?: 'create' | 'undecided';
  /**
   * 점수가 적힌 경기 줄은 그날 이미 있는 경기에 점수만 넣고, 그날 경기가 없으면 넣지 않는다 (기록 입력 화면에서 켠다).
   * 경기 일정을 먼저 적고 점수는 나중에 넣으니, 경기 일정이 없는 날의 점수는 내가 나가지 않은 경기다.
   * 캘린더에서 가져온 줄(scheduleLines)은 캘린더 일정이 곧 경기 일정이라 그대로 넣는다.
   */
  scoreNeedsMatch?: boolean;
  /** 캘린더에서 가져온 줄 (경기 일정이라 점수가 있어도 새 경기로 넣는다) */
  scheduleLines?: ReadonlySet<string>;
}

/** 새로 만드는 팀의 기본 시간 */
const NEW_TEAM_MINUTES = 90;

/** 이름·항목 앞뒤에 올 수 있는 구분 문자 */
const SEP = '\\s,，、|/·•;:：()（）\\[\\]{}<>~+&\\-–—=';
const SEP_RE = new RegExp(`^[${SEP}.]+|[${SEP}.]+$`, 'gu');

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 글자 사이 띄어쓰기를 무시하고 앞뒤가 구분 문자인 이름 */
const PATTERN_CACHE = new Map<string, RegExp>();

export function namePattern(name: string, suffix = ''): RegExp {
  const cacheKey = `${name}\u0000${suffix}`;
  const cached = PATTERN_CACHE.get(cacheKey);
  if (cached) return cached;
  const pattern = buildNamePattern(name, suffix);
  if (PATTERN_CACHE.size < 5000) PATTERN_CACHE.set(cacheKey, pattern);
  return pattern;
}

/** 이름 바로 뒤에 붙여 써도 되는 말 ('블랙핑크훈련', '블랙핑크3:0', '블랙핑크vs트리걸스', '퀸즈하키', '블핑아이스하키') */
const GLUED_AFTER = '훈련|경기|연습|레슨|시합|게임|아이스\\s*하키|하키|hockey|vs|\\d';

function buildNamePattern(name: string, suffix: string): RegExp {
  // 이름 안의 띄어쓰기는 있어도 없어도 된다 ('블랙 핑크' = '블랙핑크'). 줄여 부르는 이름도 같은 팀 ('블핑' = 블랙핑크)
  const variants = [name, ...shortNamesOf(name)].map((variant) =>
    [...normalizeName(variant)].filter((char) => !/\s/u.test(char)).map(escapeRegExp).join('\\s*'),
  );
  return new RegExp(`(^|[${SEP}]|vs\\.?)(${variants.join('|')})${suffix}(?=$|[${SEP}]|${GLUED_AFTER})`, 'iu');
}


function clean(value: string): string {
  const text = value.replace(/\s+/gu, ' ').replace(SEP_RE, '').trim();
  // 끝의 닫는 괄호까지 떼었으면 다시 붙인다 ('3(팬츠!!!)')
  const open = (text.match(/[(（]/gu) ?? []).length;
  const close = (text.match(/[)）]/gu) ?? []).length;
  return open > close ? `${text})` : text;
}

/** 찾은 부분을 공백으로 바꿔 지운다 */
function cut(text: string, start: number, end: number): string {
  return `${text.slice(0, start)} ${text.slice(end)}`;
}

interface Found {
  start: number;
  end: number;
  groups: string[];
}

function find(text: string, pattern: RegExp): Found | null {
  const match = pattern.exec(text);
  if (!match) return null;
  const lead = match[1] ?? '';
  return { start: match.index + lead.length, end: match.index + match[0].length, groups: match.slice(2) };
}

// ---------- 날짜 ----------

const DATE_FULL = /(^|[^\d])(\d{4})\s*(?:[./-]|년)\s*(\d{1,2})\s*(?:[./-]|월)\s*(\d{1,2})(?!\d)(?:\s*일)?\.?/u;
const DATE_COMPACT = /(^|[^\d])(20\d{2})(\d{2})(\d{2})(?!\d)/u;
const DATE_SHORT_YEAR = /(^|[^\d:])(\d{2})[./-](\d{1,2})[./-](\d{1,2})(?![\d:])\.?/u;
const DATE_NO_YEAR = /(^|[^\d:.])(\d{1,2})\s*(?:[./]|월)\s*(\d{1,2})(?!\d|\s*(?:시간|분)|:)(?:\s*일)?\.?/u;
const WEEKDAY = new RegExp(`^\\s*[(（\\[]?\\s*[월화수목금토일](?:요일)?\\s*[)）\\]]?(?=$|[${SEP}])`, 'u');

type DateHit = { ok: true; key: LocalDateKey; year: number; explicitYear: boolean; start: number; end: number } | { ok: false; reason: string };

function findDate(text: string, carryYear: number | null, today: LocalDateKey): DateHit | null {
  const todayYear = Number(today.slice(0, 4));
  let hit: Found | null;
  let year: number;
  let month: number;
  let day: number;
  let explicitYear = true;
  if ((hit = find(text, DATE_FULL) ?? find(text, DATE_COMPACT))) {
    [year, month, day] = hit.groups.map(Number) as [number, number, number];
  } else if ((hit = find(text, DATE_SHORT_YEAR))) {
    const [yy, mm, dd] = hit.groups.map(Number) as [number, number, number];
    [year, month, day] = [2000 + yy, mm, dd];
  } else if ((hit = find(text, DATE_NO_YEAR))) {
    [month, day] = hit.groups.map(Number) as [number, number];
    explicitYear = false;
    year = carryYear ?? todayYear;
  } else {
    return null;
  }

  const toKey = (y: number) => `${y}-${pad2(month)}-${pad2(day)}` as LocalDateKey;
  if (!isSupportedYear(year) || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    return { ok: false, reason: '없는 날짜예요' };
  }
  let key = toKey(year);
  // 연도 없이 적은 날짜가 아직 안 왔다면 작년 기록으로 본다
  if (!explicitYear && carryYear === null && key > today && day <= daysInMonth(year - 1, month)) {
    year -= 1;
    key = toKey(year);
  }
  if (key > today) return { ok: false, reason: '아직 오지 않은 날짜예요' };

  let end = hit.end;
  const weekday = WEEKDAY.exec(text.slice(end));
  if (weekday) end += weekday[0].length;
  return { ok: true, key, year, explicitYear, start: hit.start, end };
}

// ---------- 팀 ----------

function findTeam(text: string, teams: readonly { team: Team; pattern: RegExp }[]): { team: Team; start: number; end: number } | null {
  let best: { team: Team; start: number; end: number } | null = null;
  for (const { team, pattern } of teams) {
    const hit = find(text, pattern);
    if (!hit) continue;
    if (!best || hit.start < best.start || (hit.start === best.start && hit.end - hit.start > best.end - best.start)) {
      best = { team, start: hit.start, end: hit.end };
    }
  }
  return best;
}

// ---------- 시간·점수·종류·항목 ----------

const HOURS = new RegExp(`(^|[${SEP}])(\\d{1,2}(?:\\.\\d+)?)\\s*시간(?:\\s*(\\d{1,2})\\s*분)?(?=$|[${SEP}])`, 'u');
const MINUTES = new RegExp(`(^|[${SEP}])(\\d{1,4})\\s*분(?=$|[${SEP}])`, 'u');
// 점수: 3:2, 3 : 2, 3대2, 3-2, 3–2 ('7-9시'·'3-4월' 같은 범위, '1:1 레슨'은 빼고)
const SCORE = new RegExp(`(^|[^\\d])(${SCORE_NUMBER})\\s*(?::|：|대|-|–|—)\\s*(${SCORE_NUMBER})(?!\\d)(?!\\s*(?:시|분|월|일|회|레슨|강습|코칭|수업|과외|훈련|상담|면담|피티|PT))`, 'iu');
/** 나의 골·페널티: '1골'·'골 2'·'페널티 1'·'2페널티'·'PIM 2' */
// 앞이 ':'·'-'이면 점수의 일부('2:1 골 2'의 '1 골')라 띄어쓰기·쉼표·괄호 뒤에서만
const PERSONAL_LEAD = '(^|[\\s,，|/·()（）\\[\\]])';
const GOAL_TEXT = new RegExp(`${PERSONAL_LEAD}(?:(\\d{1,2})\\s*골|골\\s*(\\d{1,2}))(?=$|[${SEP}])`, 'u');
const PENALTY_TEXT = new RegExp(`${PERSONAL_LEAD}(?:(\\d{1,2})\\s*(?:페널티|패널티|PIM)|(?:페널티|패널티|PIM)\\s*(\\d{1,2}))(?=$|[${SEP}])`, 'iu');

/** 나의 골·페널티를 읽고 그 글은 뗀다 */
function readPersonal(text: string): { goals: number; penalties: number; rest: string; found: string } {
  let rest = text;
  let goals = 0;
  let penalties = 0;
  const found: string[] = [];
  for (let hit = find(rest, GOAL_TEXT); hit; hit = find(rest, GOAL_TEXT)) {
    goals += Number(hit.groups[0] ?? hit.groups[1] ?? 0);
    found.push(clean(rest.slice(hit.start, hit.end)));
    rest = cut(rest, hit.start, hit.end);
  }
  for (let hit = find(rest, PENALTY_TEXT); hit; hit = find(rest, PENALTY_TEXT)) {
    penalties += Number(hit.groups[0] ?? hit.groups[1] ?? 0);
    found.push(clean(rest.slice(hit.start, hit.end)));
    rest = cut(rest, hit.start, hit.end);
  }
  return { goals: Math.min(goals, DATA_LIMITS.maxPersonal), penalties: Math.min(penalties, DATA_LIMITS.maxPersonal), rest, found: found.join(' ') };
}

/** 훈련이라는 말 (점수처럼 보이는 숫자가 있어도 훈련) */
const TRAINING_HINT = /훈련|연습|레슨|강습|운동|스케이팅|드릴|체력/u;
/** 19:30·10:15처럼 시각으로 흔한 모양 */
function clockLike(left: number, right: string): boolean {
  return right.length === 2 && ['00', '10', '15', '20', '30', '40', '45', '50'].includes(right) && left >= 5 && left <= 23;
}
/** 경기 결과 말 (점수와 같이 있으면 경기) */
const RESULT_WORD = new RegExp(`(^|[${SEP}])(승부치기\\s*(?:승리?|패배?)?|슛아웃\\s*(?:승리?|패배?)?|연장\\s*(?:승리?|패배?)?|(?:SO|OT)\\s*(?:승리?|패배?|W|L)|승리?|패배?|무승부|무|점수|스코어|결과)(?=$|[${SEP}])`, 'iu');
/** 결과가 점수로 이미 드러나는 말 (메모에서 뺀다). 승부치기·연장은 남긴다 */
const PLAIN_RESULT = new RegExp(`(^|[${SEP}])(승리?|패배?|무승부|무|점수|스코어|결과)(?=$|[${SEP}])`, 'giu');
const MATCH_WORD = new RegExp(`(^|[${SEP}])(경기|시합|친선전|친선\\s*경기|연습\\s*경기|게임|매치|match|game)(?=$|[${SEP}])`, 'iu');
/** 경기 단계·결과 말 (상대 팀이 아니라 메모) */
const STAGE_WORD = new RegExp(`(^|[${SEP}])(예선|본선|결승|준결승|준준결승|\\d{1,2}강|첫\\s*승|승리|패배|무승부|연습|친선|원정|홈|리그전|조별|라운드\\s*\\d*|\\d+\\s*차전)(?=$|[${SEP}])`, 'u');
/** 대회 이름 (한돈배·회장배·○○리그·○○컵·○○토너먼트): 경기로 보고 이름은 메모로 남긴다. '○○대회'는 하키가 아니다 */
/** '○○배'지만 대회가 아닌 말 (예배·선배·후배·택배·세배·건배…) */
const NOT_CUP = '(?<![예선후택세참경숭건축재분지고])';
const TOURNAMENT = new RegExp(`(^|[${SEP}])([가-힣A-Za-z0-9]{1,20}(?:${NOT_CUP}배|리그|컵|토너먼트|챔피언십|선수권|cup|league))(?=$|[${SEP}])`, 'iu');
const VERSUS = new RegExp(`(^|[${SEP}])(vs\\.?)`, 'iu');

/** 하키와 관련된 낱말 (팀 이름이 빠진 줄을 알아보는 데 쓴다) */
export const HOCKEY_WORD = /하키|훈련|경기|시합|대회|연습|레슨|스케이팅|링크|hockey/iu;
/** 팀 이름 없이도 하키 일정으로 보고 자동으로 넣는 낱말 */
export const HOCKEY_CORE = /하키|hockey/iu;
/** 캘린더 일정 중 팀 이름이 없어도 하키 경기로 보고 넣는 말 */
export const MATCH_HINT = /(?:^|[\s,·()[\]/-])(?:경기|시합|친선전)(?=$|[\s,·()[\]/\d-])|[가-힣A-Za-z0-9](?<![예선후택세참경숭건축재분지고])배(?=$|[\s,·()[\]/-])|리그|토너먼트|컵|챔피언십|선수권|\bvs\.?\b|\bmatch\b|\bgame\b/iu;

const FILLER_WORDS = new RegExp(`(^|[${SEP}])((?:아이스\\s*)?하키|(?:ice\\s*)?hockey|훈련|운동|연습|정기)(?=$|[${SEP}])`, 'giu');

const SKILL_ALIASES: Partial<Record<SkillId, readonly string[]>> = {
  puckHandling: ['스틱 핸들링'],
  warmup: ['워밍업', '워밍 업'],
  goalie: ['골키퍼'],
  backSkating: ['백 스케이팅'],
};

const SKILL_PATTERNS: readonly { id: SkillId; pattern: RegExp; length: number }[] = TRAINING_SKILLS.flatMap((skill) =>
  [skill.label, ...(SKILL_ALIASES[skill.id] ?? [])].map((name) => ({ id: skill.id, pattern: namePattern(name), length: name.replace(/\s/gu, '').length })),
).sort((a, b) => b.length - a.length);

/**
 * 이 글을 경기로 읽을지 (경기·게임·시합·vs·○○배). 캘린더 일정에 기본 시간을 붙일 때 쓴다.
 */
export function looksLikeMatch(text: string): boolean {
  // 경기·게임·시합·vs·○○배가 있어야 경기 (숫자만으로는 경기가 아니다)
  return Boolean(find(text, MATCH_WORD) || find(text, TOURNAMENT) || find(text, VERSUS));
}

function readMinutes(text: string): { minutes: number | null; rest: string; error?: string } {
  const hours = find(text, HOURS);
  if (hours) {
    const total = Math.round(Number(hours.groups[0]) * 60 + Number(hours.groups[1] ?? 0));
    return check(total, cut(text, hours.start, hours.end));
  }
  const minutes = find(text, MINUTES);
  if (minutes) return check(Number(minutes.groups[0]), cut(text, minutes.start, minutes.end));
  return { minutes: null, rest: text };

  function check(total: number, rest: string) {
    if (!Number.isFinite(total) || total < 1 || total > DATA_LIMITS.maxMinutes) return { minutes: null, rest, error: '시간은 1분부터 23시간 59분까지 적을 수 있어요' };
    return { minutes: total, rest };
  }
}

function readSkills(text: string): { skillMinutes: SkillMinutes; rest: string } {
  const skillMinutes: SkillMinutes = {};
  let rest = text;
  for (const { id, pattern } of SKILL_PATTERNS) {
    let hit = find(rest, pattern);
    while (hit) {
      skillMinutes[id] = 0;
      rest = cut(rest, hit.start, hit.end);
      hit = find(rest, pattern);
    }
  }
  return { skillMinutes, rest };
}

function firstWord(text: string): string {
  const word = clean(text).split(new RegExp(`[${SEP}]+`, 'u'))[0] ?? '';
  return word.length > 12 ? `${word.slice(0, 12)}…` : word;
}

/** 상대 팀 이름을 지운 글 (하키 말만 남았는지 볼 때) */
function withoutNames(text: string, names: readonly string[]): string {
  let rest = text;
  for (const name of names) {
    const hit = find(rest, namePattern(name));
    if (hit) rest = cut(rest, hit.start, hit.end);
  }
  return rest;
}

// ---------- 처음 보는 팀 ----------

const UNDECIDED_AT_START = /^[\s,|/·•;:]*팀\s*미정(?=$|[\s,|/·•;:()])/u;
/** 팀 이름 바로 뒤에 올 만한 말: 종류·시간·vs */
const AFTER_TEAM = /^(?:훈련|경기|시합|연습|레슨|친선전|친선|게임|매치|match|game|vs\.?|\d)/iu;
/** 팀 이름으로 보지 않는 말 */
const NOT_TEAM = /^(?:\d|오전|오후|아침|저녁|밤|정기|운동|개인|자유|레슨|강습|링크)/u;

/**
 * 날짜 바로 뒤 첫 낱말이 등록되지 않은 팀 이름인지 본다.
 * '로켓츠 훈련 1시간', '로켓츠 경기 vs 이글스', '로켓츠'처럼 바로 뒤가 비었거나 종류·시간일 때만 팀으로 본다.
 * ('친구랑 아이스하키' 같은 일정 제목을 팀으로 만들지 않도록)
 */
function findNewTeam(text: string): { name: string; start: number; end: number } | null {
  const undecided = UNDECIDED_AT_START.exec(text);
  if (undecided) return { name: UNDECIDED_TEAM_NAME, start: 0, end: undecided[0].length };
  const match = new RegExp(`^[${SEP}]*([^${SEP}]+)`, 'u').exec(text);
  if (!match || match[1] === undefined) return null;
  let word = match[1];
  const end = match[0].length;
  if (word.length > 1 && word.endsWith('팀')) word = word.slice(0, -1);
  if (word.length > DATA_LIMITS.teamName || NOT_TEAM.test(word) || HOCKEY_WORD.test(word)) return null;
  if (MATCH_WORD.test(word) || TOURNAMENT.test(word) || STAGE_WORD.test(word) || VERSUS.test(word)) return null;
  if (SKILL_PATTERNS.some(({ pattern }) => pattern.test(word))) return null;
  const next = text.slice(end).replace(new RegExp(`^[${SEP}]+`, 'u'), '');
  // 팀 이름 바로 뒤가 종류·시간·훈련 항목이어야 한다. ('어린이 예배 1시간'처럼 뒤쪽 어딘가에 시간이 있다고 팀으로 보지 않는다)
  const timeFirst = find(next, HOURS)?.start === 0 || find(next, MINUTES)?.start === 0;
  if (next && !AFTER_TEAM.test(next) && !timeFirst && !SKILL_PATTERNS.some(({ pattern }) => find(next, pattern)?.start === 0)) return null;
  return { name: normalizeName(word), start: 0, end };
}

// ---------- 그날 경기에 점수 넣기 ----------

/** 이미 있는 기록에 새로 읽은 경기 점수·상대를 넣은 모습 (시간·메모는 그대로, 팀 미정이면 새 팀으로) */
function mergeMatch(target: HockeyRecord, input: Extract<RecordInput, { kind: 'match' }>, undecidedIds: ReadonlySet<string>): RecordInput {
  const known = target.kind === 'match' ? target : null;
  const teamId = undecidedIds.has(target.teamId) && !isNewTeamId(input.teamId) ? input.teamId : target.teamId;
  // 메모는 겹치지 않게: 한쪽이 다른 쪽을 담고 있으면 긴 쪽
  const memo = !input.memo || target.memo.includes(input.memo) ? target.memo : input.memo.includes(target.memo) ? input.memo : [target.memo, input.memo].filter(Boolean).join(' ');
  return {
    kind: 'match',
    date: target.date,
    teamId,
    totalMinutes: target.totalMinutes,
    memo: memo.slice(0, DATA_LIMITS.memo),
    opponentName: input.opponentName !== UNKNOWN_OPPONENT ? input.opponentName : (known?.opponentName ?? UNKNOWN_OPPONENT),
    myScore: input.myScore ?? known?.myScore ?? null,
    opponentScore: input.opponentScore ?? known?.opponentScore ?? null,
    // 나의 골·페널티: 새로 적었으면 그것, 아니면 이미 적어 둔 것
    ...personalFields(input.myGoals ?? known?.myGoals, input.myPenalties ?? known?.myPenalties),
  };
}

function sameMatch(target: HockeyRecord, merged: RecordInput): boolean {
  return (
    target.kind === 'match' &&
    merged.kind === 'match' &&
    target.teamId === merged.teamId &&
    target.opponentName === merged.opponentName &&
    target.myScore === merged.myScore &&
    target.opponentScore === merged.opponentScore &&
    (target.myGoals ?? 0) === (merged.myGoals ?? 0) &&
    (target.myPenalties ?? 0) === (merged.myPenalties ?? 0) &&
    target.memo === merged.memo
  );
}

// ---------- 표 (경기 기록 표 붙여 넣기) ----------

/** 표 칸 나누기: '|' 또는 탭 */
const CELL_SPLIT = /\s*[|\t｜]\s*/u;
/** 표의 머리줄 ('날짜 | 상대 팀 | 퀸즈-상대 | 결과') */
const COLUMN_HEADER = /날짜|일자|date/iu;
const COLUMN_WORDS = /상대|결과|점수|스코어|score|result|opponent/iu;
const SCORE_CELL = /^\(?\s*(\d{1,2})\s*[-–—:：대]\s*(\d{1,2})\s*\)?$/u;
const RESULT_CELL = /^(?:(?:승부치기|슛아웃|연장|SO|OT)\s*)?(?:승리?|패배?|무승부|무|W|L|D|win|loss|draw)$/iu;
/** 대회 이름이 들어간 제목줄 ('2025 한돈배 여자 아이스하키리그 | 퀸즈') */
const HEADER_WORD = /리그|컵|배|대회|토너먼트|챔피언십|선수권|league|cup/iu;

/** 표 한 줄을 읽기 쉬운 줄로: '2025.06.18 | 헤라 B | 1-4 | 패' → '2025.06.18 경기 vs 헤라 B 1:4' (+ 메모: 승부치기 패) */
function tableRowToLine(
  raw: string,
  teamPatterns: readonly { team: Team; pattern: RegExp }[],
  today: LocalDateKey,
  contextTeam: Team | null,
): { body: string; note: string; usedContext: boolean } | null {
  if (!CELL_SPLIT.test(raw)) return null;
  const cells = raw.split(CELL_SPLIT).map((cell) => cell.trim()).filter(Boolean);
  if (cells.length < 2) return null;
  const dateIndex = cells.findIndex((cell) => findDate(cell, null, today) !== null && !SCORE_CELL.test(cell));
  if (dateIndex < 0) return null;
  // 한 칸에 '블랙핑크 11-5 블루베어스'처럼 팀·점수·상대를 같이 적었으면 그 칸을 그대로 읽는다
  const inner = cells.findIndex((cell, index) => index !== dateIndex && !SCORE_CELL.test(cell) && SCORE.test(cell));
  if (inner >= 0) {
    const cell = cells[inner] as string;
    const named = teamPatterns.some(({ pattern }) => pattern.test(cell));
    const rest = cells.filter((_, index) => index !== dateIndex && index !== inner);
    const isPersonal = (item: string) => Boolean(readPersonal(item).found) && !clean(readPersonal(item).rest);
    const result = rest.filter((item) => RESULT_CELL.test(item) || isPersonal(item));
    const others = rest.filter((item) => !RESULT_CELL.test(item) && !isPersonal(item));
    const body = [cells[dateIndex], named ? '' : contextTeam?.name, '경기', cell, ...result].filter(Boolean).join(' ');
    return { body, note: others.join(' '), usedContext: !named && contextTeam !== null };
  }
  let team = '';
  let opponent = '';
  let score = '';
  let result = '';
  const others: string[] = [];
  const personalCells: string[] = [];
  cells.forEach((cell, index) => {
    if (index === dateIndex) return;
    const scoreHit = SCORE_CELL.exec(cell);
    if (scoreHit && !score) score = `${scoreHit[1]}:${scoreHit[2]}`;
    else if (readPersonal(cell).found && !clean(readPersonal(cell).rest)) personalCells.push(cell);
    else if (RESULT_CELL.test(cell) && !result) result = cell;
    // 내 팀 칸: 표 제목줄의 팀이 있으면 그 팀만 (다른 등록 팀 이름은 상대 팀)
    else if (!team && teamPatterns.some(({ team: item, pattern }) => (!contextTeam || item.id === contextTeam.id) && find(cell, pattern)?.start === 0 && clean(cell.slice(find(cell, pattern)?.end ?? 0)) === '')) team = cell;
    else if (!opponent) opponent = cell;
    else others.push(cell);
  });
  if (!opponent && !score) return null;
  const usedContext = !team && contextTeam !== null;
  const body = [cells[dateIndex], team || contextTeam?.name, '경기', opponent ? `vs ${opponent}` : '', score, result, ...personalCells].filter(Boolean).join(' ');
  return { body, note: others.join(' '), usedContext };
}

// ---------- 전체 ----------

export function parseRecordText(text: string, options: ImportOptions): ImportParseResult {
  const teamPatterns = options.teams.map((team) => ({ team, pattern: namePattern(team.name, '(?:\\s*팀)?') }));
  // 예전에 만난 상대 + 하키팀 목록(내 팀 빼고): 상대 팀 이름이 여러 낱말이어도('부산 블루윙스') 통째로 알아본다
  const knownOpponents = [
    ...new Set([
      ...options.existing.filter((record) => record.kind === 'match').map((record) => (record.kind === 'match' ? record.opponentName : '')),
      ...opponentDirectoryNames(options.teams.map((team) => team.name)),
    ]),
  ].filter(Boolean);
  // 이미 있는 기록: 같은 날·같은 팀·같은 종류마다 몇 개 있는지. 줄 하나가 기록 하나와 짝지어지면 그만큼 줄인다
  const existingCounts = new Map<string, number>();
  for (const record of options.existing) {
    const key = `${record.date}|${record.teamId}|${record.kind}`;
    existingCounts.set(key, (existingCounts.get(key) ?? 0) + 1);
  }
  const rows: ImportRow[] = [];
  const inputs: RecordInput[] = [];
  let carryYear: number | null = null;
  let truncated = false;
  let counted = 0;
  let fallbackCount = 0;
  const unknownTeams = options.unknownTeams ?? 'create';
  const created = new Map<string, Team>();
  const unknownNames: string[] = [];
  /** 이름에 맞는 팀: 등록된 팀 → 이번에 만든 팀 → 새로 만들기 */
  const teamNamed = (name: string): Team => {
    const key = nameKey(name);
    const known = options.teams.find((team) => nameKey(team.name) === key) ?? created.get(key);
    if (known) return known;
    const input = guessTeamInput(name, [...options.teams, ...created.values()], NEW_TEAM_MINUTES);
    const team: Team = { id: `${NEW_TEAM_PREFIX}${key}`, ...input, active: true, createdAt: '' };
    created.set(key, team);
    return team;
  };
  // 따로 고르지 않으면 팀 이름 없는 하키 일정은 '팀 미정'으로
  const pickFallback = (): Team | null => ((options.fallbackTeam ?? 'undecided') === 'undecided' ? teamNamed(UNDECIDED_TEAM_NAME) : (options.fallbackTeam as Team | null));

  // 그날 이미 있는 경기에 점수를 넣을 때, 한 기록에 두 줄이 들어가지 않게
  const updated = new Set<RecordId>();
  const undecidedIds = new Set(options.teams.filter((team) => isUndecidedTeamName(team.name)).map((team) => team.id));
  // 표 제목줄('2025 한돈배 여자 아이스하키리그 | 퀸즈')에서 읽은 팀·대회 이름: 아래 줄에 팀 이름이 없으면 이 팀
  let context: { team: Team; memo: string } | null = null;

  const lines = text.normalize('NFC').split(/\r\n?|\n/u);
  for (let index = 0; index < lines.length; index += 1) {
    const original = (lines[index] ?? '').replace(/\u00a0/gu, ' ').trim();
    if (!original) continue;
    const doubtful = original.includes(DOUBT_MARK);
    const raw = original.split(DOUBT_MARK).join(' ').replace(/\s+/gu, ' ').trim();
    if (!raw) continue;
    if (counted >= IMPORT_MAX_LINES) {
      truncated = true;
      break;
    }
    counted += 1;
    const line = index + 1;
    const error = (reason: string, review?: { date: LocalDateKey; title: string }) => rows.push({ status: 'error', line, text: raw, reason, doubtful, ...(review ? { review } : {}) });
    // 글머리표·번호 목록 정리 ("- ", "• ", "1) ")
    let body = raw.replace(/^(?:[-•·*▪◦–—]+\s*|\(?\d{1,4}[.)]\s+(?=\d))/u, '');
    // 경기 기록 표의 한 줄 ('2025.06.18 | 헤라 B | 1-4 | 패')
    const table = tableRowToLine(body, teamPatterns, options.today, context?.team ?? null);
    if (table) body = table.body;

    const date = findDate(body, carryYear, options.today);
    if (!date) {
      // 표 머리줄은 건너뛰고, 대회·팀 제목줄은 아래 줄의 팀·대회 이름으로
      if (COLUMN_HEADER.test(body) && COLUMN_WORDS.test(body)) continue;
      const headerTeam = findTeam(body, teamPatterns);
      const headerCup = headerTeam ? null : tournamentOf(body);
      const cupTeam = headerCup?.team ? (options.teams.find((team) => nameKey(team.name) === nameKey(headerCup.team as string)) ?? null) : null;
      const team = headerTeam?.team ?? cupTeam;
      if (team && (CELL_SPLIT.test(body) || HEADER_WORD.test(body))) {
        const label = headerTeam ? cut(body, headerTeam.start, headerTeam.end) : body;
        const year = /(?:^|\D)(20\d{2})(?!\d)/u.exec(label);
        if (year && isSupportedYear(Number(year[1]))) carryYear = Number(year[1]);
        context = { team, memo: clean(label.replace(/[|\t｜]/gu, ' ').replace(/(?:^|\s)20\d{2}(?=\s|$)/u, ' ')) };
        continue;
      }
      error('날짜를 찾지 못했어요');
      continue;
    }
    if (!date.ok) {
      error(date.reason);
      continue;
    }
    // 원래 일정 제목 (날짜·시간을 뗀 것): 사람이 훈련·경기·삭제를 고를 때 보여 준다
    const title = clean(readMinutes(cut(body, date.start, date.end)).rest);
    if (date.explicitYear) carryYear = date.year;
    // 띄어쓰기 여부와 상관없이 읽도록 붙여 쓴 말을 띄운다
    let rest = spaceOut(cut(body, date.start, date.end));

    let found: { team: Team; start: number; end: number } | null = findTeam(rest, teamPatterns);
    // 등록되지 않은 팀 이름: 새 팀으로 만들거나 팀 미정으로 (원래 이름은 메모에 남긴다)
    let memoPrefix = '';
    // 등록한 팀이 없는 줄은 하키와 상관없는 말(대회·예배·회식·직관…)이 있으면 받지 않는다.
    // 보는 일정(관람·직관·중계·올림픽 하키…)은 팀 이름이 있어도 받지 않는다
    if ((!found && excludedTitle(rest)) || watchingOnly(rest)) {
      error('하키 일정이 아니에요', { date: date.key, title });
      continue;
    }
    // 대회·리그 이름(레이디스컵·비어리그…): 팀 이름이 없으면 그 대회의 팀 (등록하지 않은 팀이면 팀 이름 없는 일정처럼)
    // 표 제목줄의 팀이 있으면 그 팀이 먼저
    const cup = tournamentOf(rest);
    let cupTeam: Team | null = null;
    const fromContext = (!found && context !== null) || Boolean(table?.usedContext);
    if (!found && context) cupTeam = context.team;
    else if (!found && cup) {
      const mapped = cup.team ? (options.teams.find((team) => nameKey(team.name) === nameKey(cup.team as string)) ?? null) : null;
      cupTeam = mapped ?? (options.fallbackTeam !== null ? pickFallback() : teamNamed(UNDECIDED_TEAM_NAME));
    }
    if (!found && !cupTeam) {
      const fresh = findNewTeam(rest);
      if (fresh) {
        const undecided = isUndecidedTeamName(fresh.name);
        if (!undecided && !unknownNames.some((name) => nameKey(name) === nameKey(fresh.name))) unknownNames.push(fresh.name);
        if (undecided || unknownTeams === 'create') {
          found = { team: teamNamed(fresh.name), start: fresh.start, end: fresh.end };
        } else {
          found = { team: teamNamed(UNDECIDED_TEAM_NAME), start: fresh.start, end: fresh.end };
          memoPrefix = fresh.name;
        }
      }
    }
    // 팀 이름 없이 하키·아이스하키·한돈배가 있거나, 거의 '경기'·'훈련'뿐인 줄('경기 vs 트리걸스 3:0')만 고른 팀으로.
    // ('노래 경기'·'걷기 대회'처럼 다른 말이 붙으면 받지 않는다)
    const fallback = !found && !cupTeam && options.fallbackTeam !== null && (CALENDAR_HOCKEY.test(rest) || genericOnly(withoutNames(rest, knownOpponents))) ? pickFallback() : null;
    if (!found && !fallback && !cupTeam) {
      const word = firstWord(rest);
      error(word && !HOCKEY_WORD.test(word) ? `등록된 팀이 아니에요 · ${word}` : '팀 이름이 없어요', { date: date.key, title });
      continue;
    }
    const team = found?.team ?? cupTeam ?? (fallback as Team);
    if (found) rest = cut(rest, found.start, found.end);
    // 경기인 대회 이름은 떼어 메모 맨 앞에 (상대 팀으로 읽지 않도록)
    let cupLabel = '';
    const cupHit = cup?.kind === 'match' ? tournamentOf(rest) : null;
    if (cupHit) {
      cupLabel = clean(rest.slice(cupHit.start, cupHit.end));
      rest = cut(rest, cupHit.start, cupHit.end);
    }

    const time = readMinutes(rest);
    if (time.error) {
      error(time.error);
      continue;
    }
    rest = time.rest;
    // 시간을 안 적었으면 팀 기본 시간, 시간이 정해진 대회·장소면 그 시간 (경기는 아래에서 1시간으로)
    let totalMinutes = time.minutes ?? cup?.minutes ?? team.defaultMinutes;
    const notes: string[] = [];
    if (fallback) notes.push('팀 이름 없는 하키 일정');
    else if (cupTeam && cup) notes.push(cup.team && nameKey(cupTeam.name) === nameKey(cup.team) ? `${cup.label} → ${cupTeam.name}` : '팀 이름 없는 하키 일정');
    // 위 줄 연도를 따른 건 그대로 두고, 연도를 짐작했을 때만 알린다
    if (!date.explicitYear && carryYear === null) notes.push(`${date.year}년으로 읽었어요`);

    // 나의 골·페널티 ('1골 페널티 2'): 경기면 기록에, 훈련이면 메모로 되돌린다
    const personal = readPersonal(rest);
    rest = personal.rest;
    const tournament = find(rest, TOURNAMENT);
    const matchWord = find(rest, MATCH_WORD) ?? tournament ?? (cupLabel ? { start: 0, end: 0, groups: [] } : null);
    const versus = find(rest, VERSUS);
    // 경기·게임(시합·vs·○○배 포함)이라는 말이 없으면 훈련. 숫자:숫자가 있어도 훈련이고 숫자는 메모에 남긴다 ('블랙핑크 훈련 10:15').
    // 다만 상대 팀 이름(하키팀 목록·예전 상대)과 점수가 같이 있으면 경기 ('블랙핑크 트리걸스 3:0')
    const scoreHit = find(rest, SCORE);
    // 점수와 같이 아는 상대 팀 이름·결과 말(승·패·승부치기)이 있거나, 경기 기록 표 아래 줄이면 경기
    // 팀 이름 + 다른 이름 + 점수('퀸즈 워리어케인스 2:3')도 경기. 훈련 말이 있거나 시각처럼 보이면(10:15) 아니다
    const opponentLike =
      scoreHit !== null &&
      !clockLike(Number(scoreHit.groups[0]), scoreHit.groups[1] ?? '') &&
      !TRAINING_HINT.test(rest) &&
      Object.keys(readSkills(rest).skillMinutes).length === 0 &&
      wordsOf(cut(rest, scoreHit.start, scoreHit.end)).some((word) => !isAllowedWord(word) && !/^\d/u.test(word) && !excludedTitle(word));
    const opponentWithScore =
      scoreHit !== null && !matchWord && !versus && (knownOpponents.some((name) => find(rest, namePattern(name)) !== null) || RESULT_WORD.test(rest) || fromContext || opponentLike);
    const score = matchWord || versus || opponentWithScore ? scoreHit : null;
    let input: RecordInput;

    if (matchWord || versus || opponentWithScore) {
      if (time.minutes === null) totalMinutes = MATCH_DEFAULT_MINUTES;
      // 점수는 선택: 없으면 상대 팀만 읽는다 (예: 경기 레드윙즈)
      const myScore = score ? Number(score.groups[0]) : null;
      const opponentScore = score ? Number(score.groups[1]) : null;
      if ((myScore ?? 0) > DATA_LIMITS.maxScore || (opponentScore ?? 0) > DATA_LIMITS.maxScore) {
        error(`점수는 ${DATA_LIMITS.maxScore}점까지 적을 수 있어요`);
        continue;
      }
      // 대회 이름은 따로 떼어 메모 맨 앞에
      let body = rest;
      const tournaments: string[] = cupLabel ? [cupLabel] : [];
      for (let hit = find(body, TOURNAMENT); hit; hit = find(body, TOURNAMENT)) {
        tournaments.push(clean(body.slice(hit.start, hit.end)));
        body = cut(body, hit.start, hit.end);
      }
      for (let hit = find(body, STAGE_WORD); hit; hit = find(body, STAGE_WORD)) {
        tournaments.push(clean(body.slice(hit.start, hit.end)));
        body = cut(body, hit.start, hit.end);
      }
      const scoreHit = score ? find(body, SCORE) : null;
      const versusHit = find(body, VERSUS);
      const strip = (text: string) => {
        let out = text;
        for (const pattern of [MATCH_WORD, VERSUS]) {
          for (let hit = find(out, pattern); hit; hit = find(out, pattern)) out = cut(out, hit.start, hit.end);
        }
        return out;
      };
      let opponent = '';
      let memo = '';
      if (scoreHit) {
        // 점수 앞(경기/vs 뒤)이 상대 팀, 비어 있으면 점수 바로 뒤 첫 낱말
        // 'A vs B 3:2'면 vs와 점수 사이가 상대 팀, vs 앞은 메모
        const head = body.slice(0, scoreHit.start);
        const vs = find(head, VERSUS);
        opponent = clean(strip(vs ? head.slice(vs.end) : head));
        memo = clean([vs ? clean(strip(head.slice(0, vs.start))) : '', clean(strip(body.slice(scoreHit.end)))].join(' '));
        if (!opponent && memo) {
          const known = knownOpponents.map((name) => ({ name, hit: find(memo, namePattern(name)) })).find((item) => item.hit && item.hit.start === 0);
          if (known?.hit) {
            opponent = known.name;
            memo = clean(memo.slice(known.hit.end));
          } else {
            const [head = '', ...tail] = memo.split(/\s+/u);
            opponent = clean(head);
            memo = clean(tail.join(' '));
          }
        }
      } else if (versusHit) {
        // vs 바로 뒤가 상대 팀: 아는 팀 이름이면 통째로, 아니면 첫 낱말
        const after = clean(strip(body.slice(versusHit.end)));
        const before = clean(strip(body.slice(0, versusHit.start)));
        const known = knownOpponents.map((name) => ({ name, hit: find(after, namePattern(name)) })).find((item) => item.hit && item.hit.start === 0);
        if (known?.hit) {
          opponent = known.name;
          memo = clean([before, after.slice(known.hit.end)].join(' '));
        } else {
          const [head = '', ...tail] = after.split(/\s+/u);
          opponent = clean(head);
          memo = clean([before, ...tail].join(' '));
        }
      } else {
        // 점수도 vs도 없으면: 예전에 만난 상대 이름이 있을 때만 상대 팀, '경기 ○○'처럼 바로 뒤에 적었을 때도 상대 팀
        const plain = strip(body);
        const known = knownOpponents.filter((name) => name !== UNKNOWN_OPPONENT).map((name) => ({ name, hit: find(plain, namePattern(name)) })).find((item) => item.hit);
        if (known?.hit) {
          opponent = known.name;
          memo = clean(cut(plain, known.hit.start, known.hit.end));
        } else {
          const word = find(body, MATCH_WORD);
          const next = word && word.groups[0] !== undefined && !TOURNAMENT.test(word.groups[0] ?? '') ? clean(body.slice(word.end)).split(/\s+/u)[0] ?? '' : '';
          if (next && tournaments.length === 0) {
            opponent = clean(next);
            memo = clean(strip(cut(body, word!.end, word!.end + body.slice(word!.end).indexOf(next) + next.length)));
          } else memo = clean(plain);
        }
      }
      memo = [memoPrefix, ...tournaments, memo].filter(Boolean).join(' ');
      // 승·패·무는 점수로 드러나니 메모에서 뺀다 (승부치기 패·연장 승은 남긴다)
      if (myScore !== null) memo = clean(memo.replace(/(승부치기|슛아웃|연장|SO|OT|첫)\s*(승리?|패배?|W|L)/giu, '$1_$2').replace(PLAIN_RESULT, '$1').replace(/_/gu, ' '));
      // 상대 팀을 모르면 '상대 미정' (나중에 달력에서 고칠 수 있다)
      if (!opponent) {
        opponent = UNKNOWN_OPPONENT;
        notes.push('상대 팀 없음');
      }
      if (opponent.length > DATA_LIMITS.opponentName) {
        error(`상대 팀 이름은 ${DATA_LIMITS.opponentName}자까지예요`);
        continue;
      }
      // '로켓걸즈'처럼 다르게 적은 팀 이름은 원래 이름으로
      const canonical = canonicalTeamName(opponent);
      const opponentName = findSameName(knownOpponents, canonical) ?? normalizeName(canonical);
      if (!knownOpponents.includes(opponentName)) knownOpponents.push(opponentName);
      input = { kind: 'match', date: date.key, teamId: team.id, totalMinutes, memo: memo.slice(0, DATA_LIMITS.memo), opponentName, myScore, opponentScore, ...personalFields(personal.goals, personal.penalties) };
    } else {
      // 달력 제목에 흔한 '하키 훈련', '정기 운동' 같은 말은 메모로 남기지 않는다
      // ('체력훈련'처럼 훈련이 들어간 항목을 먼저 읽고 나서 지운다)
      const skills = readSkills(rest);
      const leftover = skills.rest.replace(FILLER_WORDS, '$1');
      input = { kind: 'training', date: date.key, teamId: team.id, totalMinutes, memo: [memoPrefix, clean(leftover), personal.found].filter(Boolean).join(' ').slice(0, DATA_LIMITS.memo), skillMinutes: skills.skillMinutes };
    }

    // 표 제목줄의 대회 이름, 표의 남은 칸은 메모로
    const extra = [fromContext ? context?.memo : '', table?.note ?? ''].filter(Boolean);
    if (extra.length > 0) input = { ...input, memo: [...extra, input.memo].filter(Boolean).join(' ').slice(0, DATA_LIMITS.memo) };

    // 그날 이미 경기가 있으면(하루에 경기는 한 번) 새로 넣지 않고 그 경기에 점수·상대를 넣는다
    // (같은 팀 경기, 없으면 그날 하나뿐인 팀 미정 경기)
    if (input.kind === 'match' && !doubtful && (input.myScore !== null || input.opponentName !== UNKNOWN_OPPONENT || input.myGoals || input.myPenalties)) {
      const sameDay = options.existing.filter((record) => record.date === input.date && !updated.has(record.id));
      const matches = sameDay.filter((record) => record.kind === 'match');
      const target = matches.find((record) => record.teamId === input.teamId) ?? (matches.length === 1 && undecidedIds.has((matches[0] as HockeyRecord).teamId) ? matches[0] : undefined);
      if (target) {
        updated.add(target.id);
        const merged = mergeMatch(target, input, undecidedIds);
        const targetKey = `${target.date}|${target.teamId}|${target.kind}`;
        existingCounts.set(targetKey, Math.max(0, (existingCounts.get(targetKey) ?? 0) - 1));
        if (sameMatch(target, merged)) {
          rows.push({ status: 'skipped', line, text: raw, reason: '이미 달력에 있어요', input, team, doubtful, title });
          continue;
        }
        const mergedTeam = options.teams.find((item) => item.id === merged.teamId) ?? team;
        const note = target.kind === 'match' && target.myScore !== null ? '점수 바꾸기' : '점수 추가';
        rows.push({ status: 'ready', line, text: raw, input: merged, team: mergedTeam, note, doubtful, title, update: { recordId: target.id, before: target } });
        continue;
      }
    }

    // 점수만 나중에 넣는 줄인데 그날 경기 일정이 없으면: 나가지 않은 경기라 넣지 않는다
    // (미리보기에서 '경기'를 누르면 그래도 넣을 수 있다)
    if (options.scoreNeedsMatch === true && !options.scheduleLines?.has(original) && input.kind === 'match' && (input.myScore !== null || input.myGoals || input.myPenalties) && !doubtful) {
      rows.push({ status: 'skipped', line, text: raw, reason: '그날 경기 일정이 없어요', input, team, doubtful, title });
      continue;
    }

    // 앱에 있는 같은 날·팀·종류 기록과 하나씩 짝짓는다: 남은 기록이 있으면 겹치는 줄, 없으면 새 기록
    // (같은 날 시간대가 다른 운동 두 번은 둘 다 넣는다. 애매한 일정은 기록을 차지하지 않는다)
    const key = `${input.date}|${input.teamId}|${input.kind}`;
    const left = existingCounts.get(key) ?? 0;
    if (left > 0) {
      if (!doubtful) existingCounts.set(key, left - 1);
      rows.push({ status: 'skipped', line, text: raw, reason: '이미 달력에 있어요', input, team, doubtful, title });
      continue;
    }
    inputs.push(input);
    if (fallback) fallbackCount += 1;
    rows.push({ status: 'ready', line, text: raw, input, team, note: notes.length > 0 ? notes.join(' · ') : null, doubtful, title });
  }

  return {
    rows,
    inputs,
    readyCount: inputs.length + rows.filter((row) => row.status === 'ready' && row.update).length,
    skippedCount: rows.filter((row) => row.status === 'skipped').length,
    errorCount: rows.filter((row) => row.status === 'error').length,
    truncated,
    fallbackCount,
    newTeams: [...created.values()].filter((team) => inputs.some((input) => input.teamId === team.id)),
    unknownNames,
  };
}

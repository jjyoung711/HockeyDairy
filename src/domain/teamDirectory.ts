import { nameKey, normalizeName } from '../utils/text';

/**
 * 국내 아이스하키 동호회 팀 목록 (여자팀·일반 성인팀·지역팀·대학 동아리, 여자부·대회 참가명·연합팀명).
 * - 팀 이름을 입력할 때 '블'만 쳐도 '블'로 시작하는 팀이 아래에 뜬다.
 * - 캘린더 일정 제목에 이 이름이 있으면 하키 일정(경기)으로 본다. 단, 내가 등록한 팀은 내 팀이다.
 * 괄호 안 영어 이름, '성인부'·'성인팀'을 뗀 이름, 지역·학교 이름을 뗀 이름도 같은 팀으로 알아본다.
 */
const RAW_NAMES = [
  // 기본 목록 128개
  '가이즈', '강릉 강호', '강릉 렉스라이온스', '강릉 아레나', '강릉 아테나', '강릉 하슬라데블스', '갤럽스', '걸크러쉬', '고려대 티그리스',
  '과천 아이스크루즈', '광운대 아이스유니콘스', '광운클럽', '광주 스타즈', '광주 아이스타이거즈', '구미이글스', '그리핀스 서울(Griffins Seoul)',
  '그릿츠', '김포트윈스', '김해 실버백스', '니케', '대구 몬스터즈', '대구 블랙나이츠 성인부', '대구 아이스피닉스', '대전 스펙스(SPHEX)', '램스',
  '레드이글스', '레인저스', '레푸스', '로닌스', '로켓걸스', '로켓츠 나이츠', '로켓츠 러너스', '로켓츠 위너스', '로켓츠 유니버스', '마르스',
  '매버릭스', '바이킹스', '백호', '뱅가드', '버텍스', '버팔로윙스', '볼트', '부산 레드라이언 성인부', '부산 블루윙스', '부산 퍽커스',
  '블랙나이츠', '블랙머신', '블랙베어스', '블랙핑크', '블루베어스', '빙신스', '서울대 캐피탈스', '성균관대 킹고립스', '세종 킹스', '소울',
  '수원이글스', '슈퍼스타즈', '스카이웨일즈', '스킬즈', '시리우스 성인팀', '썬더스', '아레스', '아수라', '아스트로스', '아이스컴뱃(ICE COMBAT)',
  '아이언이글스', '알브이디(RVD)', '앤틀러스', '어벤져스 HIGH', '에어백', '에픽원', '연세대 타이탄스', '오르카', '와이번즈걸즈', '웨스트하키',
  '웨어울브즈', '위닝머신', '의정부위니아', '재거스', '전북대 치과대학 캐나인(CANINE)', '전주 맥파이스(Magpies) 성인부', '제니우스',
  '제주이글스 성인팀', '제트라이더스', '조이플스', '창원 리카온스', '천안·아산 터틀스', '청주풍무직지', '체커스', '카멜레온즈 서포터즈',
  '커맨더스', '켈베로스', '코메츠', '퀸즈', '크랙', '크러쉬', '크레이지독', '킹콩스타', '타우루스', '타이거샥스', '탑건', '터뷸런스', '토네이도',
  '톨피도즈', '트라이던트', '트리걸스', '트위즈', '티렉스', '팀 리슬로(RE:SLO)', '팀 본(TEAM VAUGHN)', '파인트리즈', '파파이즈', '포레스트몽키',
  '포커스', '포텐나이츠', '플라이어스', '플렉스', '피키스', '핑크베놈', '하이퍽스', '하이하키', '한양대 하이스틱스', '호네츠', '화이트폭스',
  'I.I.W', 'MGIs', 'Seoul Chiefs', 'World Blades Seoul',
  // 여자부·대회 참가명·연합팀명 16개
  '수원이글스W', '재거스W', '위키드(WeKey:D)', '큐피스(Q_FEYS)', 'GTS', 'TGS', '캐피닉스', '퀸베로스', 'AWIO 개인연합', '센트럴유니온',
  '블랙폭스', '포레스트베놈', '캐피볼트', '웨스트켈베로스', '토네렉스', '코메로스',
  // 따로 더한 팀
  '캐피탈스', '엘랑', '세이렌', '와이번즈', '인천 썬더스',
] as const;

/** 앞에 붙는 지역·학교 이름 (떼어 낸 이름도 같은 팀으로 본다) */
const PLACE_PREFIX = /^(?:강릉|광주|대구|대전|부산|인천|서울대|고려대|연세대|성균관대|한양대|광운대|과천|김해|세종|전주|창원|천안·아산|전북대(?:\s+치과대학)?)\s+/u;
/** 떼어 내면 너무 흔한 말이 되는 이름은 따로 정한다 */
const EXTRA_ALIASES: Readonly<Record<string, readonly string[]>> = {
  '그리핀스 서울': ['그리핀스'],
};

/** 줄여 부르거나 다르게 적는 이름: 캘린더·붙여 넣기·팀 찾기에서 같은 팀으로 읽는다 ('블핑' = 블랙핑크, '로켓걸즈' = 로켓걸스) */
const SHORT_NAMES: Readonly<Record<string, readonly string[]>> = {
  '블랙핑크': ['블핑', '불핑', '볼핑'],
  '로켓걸스': ['로켓걸즈'],
  '와이번즈걸즈': ['와이번즈걸스'],
};

/** 줄여 부르거나 다르게 적은 이름이면 원래 이름 ('로켓걸즈' → '로켓걸스'), 아니면 그대로 */
export function canonicalTeamName(name: string): string {
  const key = name.replace(/\s+/gu, '');
  return Object.entries(SHORT_NAMES).find(([, variants]) => variants.includes(key))?.[0] ?? name;
}

export function shortNamesOf(name: string): readonly string[] {
  const key = name.replace(/\s+/gu, '');
  return SHORT_NAMES[key] ?? [];
}

/**
 * 흔한 낱말·다른 뜻이 있는 팀 이름 (볼트·소울·백호·탑건·블랙핑크·버팔로윙스…).
 * 캘린더 제목에 이 이름만 있으면 하키로 보지 않는다 (경기·훈련·점수 같은 하키 말이 같이 있어야).
 * 지역·학교를 뗀 이름, 영어 이름도 모두 여기에 든다.
 */
const COMMON_WORD_TEAMS = new Set([
  '세이렌', '가이즈', '갤럽스', '니케', '램스', '레드이글스', '레인저스', '레푸스', '로닌스', '마르스', '매버릭스', '바이킹스', '백호', '뱅가드', '버텍스',
  '버팔로윙스', '볼트', '블랙핑크', '블랙머신', '소울', '슈퍼스타즈', '스킬즈', '썬더스', '아레스', '아수라', '아스트로스', '에어백', '에픽원',
  '엘랑', '오르카', '위닝머신', '위키드', '재거스', '제니우스', '조이플스', '체커스', '커맨더스', '코메츠', '퀸즈', '크랙', '크러쉬',
  '크레이지독', '킹콩스타', '타우루스', '탑건', '토네이도', '트라이던트', '트위즈', '티렉스', '파파이즈', '포커스', '플라이어스', '플렉스',
  '피키스', '호네츠', '그릿츠', '캐피탈스', '팀 본', 'GTS', 'TGS', 'MGIs', 'I.I.W',
]);

export interface DirectoryTeam {
  /** 화면에 보이는 이름 (괄호 안 영어 이름은 뗀다) */
  name: string;
  /** 같은 팀으로 알아보는 다른 이름 */
  aliases: string[];
}

function buildEntry(raw: string): DirectoryTeam {
  const english = /\(([^)]+)\)/u.exec(raw)?.[1];
  const name = normalizeName(raw.replace(/\s*\([^)]*\)\s*/u, ' '));
  const aliases = new Set<string>();
  if (english) aliases.add(normalizeName(english));
  const noSuffix = name.replace(/\s+(?:성인부|성인팀)$/u, '');
  if (noSuffix !== name) aliases.add(noSuffix);
  const noPlace = noSuffix.replace(PLACE_PREFIX, '');
  if (noPlace !== noSuffix && noPlace.length >= 2) aliases.add(noPlace);
  for (const alias of EXTRA_ALIASES[name] ?? []) aliases.add(alias);
  aliases.delete(name);
  return { name, aliases: [...aliases] };
}

export const TEAM_DIRECTORY: readonly DirectoryTeam[] = RAW_NAMES.map(buildEntry);

// ---------- 한글 앞글자 찾기 ----------

const HANGUL_BASE = 0xac00;
const HANGUL_LAST = 0xd7a3;
const CHOSEONG = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';

function syllable(char: string): { cho: number; jung: number; jong: number } | null {
  const code = char.codePointAt(0) ?? 0;
  if (code < HANGUL_BASE || code > HANGUL_LAST) return null;
  const offset = code - HANGUL_BASE;
  return { cho: Math.floor(offset / 588), jung: Math.floor((offset % 588) / 28), jong: offset % 28 };
}

/**
 * 글자 하나가 입력 중인 글자와 맞는지. 'ㅂ'은 ㅂ으로 시작하는 모든 글자, '브'는 '블'·'브'처럼 받침만 다른 글자와 맞는다.
 * (한글을 치는 동안 '블'이 'ㅂ → 브 → 블'로 바뀌어도 목록이 끊기지 않도록)
 */
function charMatches(target: string, typed: string, last: boolean): boolean {
  if (target === typed) return true;
  if (!last) return target.toLowerCase() === typed.toLowerCase();
  const choIndex = CHOSEONG.indexOf(typed);
  const t = syllable(target);
  if (choIndex >= 0) return t !== null && t.cho === choIndex;
  const q = syllable(typed);
  if (q && t && q.jong === 0) return q.cho === t.cho && q.jung === t.jung;
  return target.toLowerCase() === typed.toLowerCase();
}

/** 띄어쓰기를 뺀 비교 키 ('부산 블루윙스' = '부산블루윙스') */
export function compactKey(value: string): string {
  return nameKey(value).replace(/\s+/gu, '');
}

/** name이 query로 시작하는지 (띄어쓰기·대소문자 무시, 마지막 글자는 입력 중이어도 된다) */
export function startsWithTyped(name: string, query: string): boolean {
  const target = [...compactKey(name)];
  const typed = [...compactKey(query)];
  if (typed.length === 0 || typed.length > target.length) return false;
  return typed.every((char, index) => charMatches(target[index] as string, char, index === typed.length - 1));
}

function wordStarts(name: string, query: string): boolean {
  return name
    .split(/[\s·]+/u)
    .slice(1)
    .some((word) => startsWithTyped(word, query));
}

/**
 * 입력한 글자로 시작하는 팀 (이름 → 다른 이름 → 중간 낱말 순).
 * 예: '블' → 블랙나이츠, 블랙머신, … 그다음 '부산 블루윙스'
 */
export function searchTeamDirectory(query: string, limit = 40): DirectoryTeam[] {
  if (!compactKey(query)) return [];
  const first: DirectoryTeam[] = [];
  const second: DirectoryTeam[] = [];
  for (const team of TEAM_DIRECTORY) {
    if (startsWithTyped(team.name, query)) first.push(team);
    else if ([...team.aliases, ...shortNamesOf(team.name)].some((alias) => startsWithTyped(alias, query)) || wordStarts(team.name, query)) second.push(team);
  }
  const byName = (a: DirectoryTeam, b: DirectoryTeam) => a.name.localeCompare(b.name, 'ko');
  return [...first.sort(byName), ...second.sort(byName)].slice(0, limit);
}

/** 이름만으로는 하키라고 하기 어려운 팀 이름인지 (흔한 낱말, 지역을 뗀 이름, 영어 이름) */
export function isCommonWordTeam(name: string): boolean {
  const key = compactKey(name);
  if ([...COMMON_WORD_TEAMS].some((word) => compactKey(word) === key)) return true;
  return !TEAM_DIRECTORY.some((team) => compactKey(team.name) === key);
}

/**
 * 내 팀이 아닌 하키팀 이름(다른 이름 포함): 긴 이름부터 ('대구 블랙나이츠'가 '블랙나이츠'보다 먼저).
 * 등록한 팀과 이름이 같은 팀(다른 이름이 같아도)은 내 팀이라 뺀다.
 */
export function opponentDirectoryNames(registered: readonly string[]): string[] {
  const mine = new Set(registered.map(compactKey));
  const names = TEAM_DIRECTORY.filter((team) => ![team.name, ...team.aliases].some((name) => mine.has(compactKey(name)))).flatMap((team) => [team.name, ...team.aliases]);
  return [...new Set(names)].sort((a, b) => compactKey(b).length - compactKey(a).length);
}

import { TRAINING_SKILLS } from '../../../domain/trainingSkills';

/**
 * 하키 일정인지 가리는 말 모음. 캘린더 가져오기와 붙여 넣기(이전 기록 복원)가 같이 쓴다.
 * 하키가 아닌 것을 하키로 넣지 않는 쪽을 먼저 지킨다.
 */

/**
 * 붙여 쓴 말을 띄어 준다: '하키훈련' → '하키 훈련', '블랙핑크vs트리걸스' → '블랙핑크 vs 트리걸스'.
 * 팀 이름 뒤에 붙인 말('블랙핑크경기')은 팀 이름을 찾을 때 알아본다.
 * '걷기대회'·'체육대회'·'성탄예배'처럼 하키와 상관없는 말은 띄우지 않는다 (하키 말로 읽히지 않도록).
 */
export function spaceOut(text: string): string {
  return text
    .replace(/(하키)(?=훈련|경기|게임|시합|대회|레슨|연습)/gu, '$1 ')
    .replace(/(?<=[가-힣])(vs\.?)/giu, ' $1')
    .replace(/(?<=(?:^|[^A-Za-z])vs\.?)(?=[가-힣])/giu, ' ');
}

/**
 * 점수: 3:0, 2:10, 3대2. 한 팀 점수는 0~15점 (우리 하키에서 15점을 넘은 적이 없다).
 * 15보다 큰 숫자(19:30, 21:00, 7:30)나 0으로 시작하는 두 자리(9:00, 09:30)는 점수가 아니라 시각이다.
 * '1:1 레슨'·'1대1 강습'처럼 일대일을 뜻하면 점수가 아니다.
 */
export const SCORE_NUMBER = '(?:1[0-5]|[0-9])';

/**
 * 이름만 봐도 하키인 대회·리그와 그 팀 (팀 이름·상대 팀이 제목에 없어도 하키 경기로 넣는다).
 * team이 null이면 팀 미정. 등록하지 않은 팀이면 팀 미정으로 넣는다.
 */
export interface TournamentRule {
  label: string;
  pattern: RegExp;
  team: string | null;
  kind: 'match' | 'training';
  /** 훈련 시간(분)이 정해져 있으면 (팀 기본 시간 대신) */
  minutes?: number;
}
export const TOURNAMENT_RULES: readonly TournamentRule[] = [
  { label: '레이디스컵', pattern: /레이디스\s*컵/u, team: '블랙핑크', kind: 'match' },
  { label: '동천리그', pattern: /동천\s*리그/u, team: '블랙핑크', kind: 'match' },
  { label: '비어리그', pattern: /비어\s*리그/u, team: '퀸즈', kind: 'match' },
  { label: '한돈배', pattern: /한돈\s*배/u, team: '퀸즈', kind: 'match' },
  // 아이스박스(물건)와 헷갈리지 않게 대회·경기 같은 말이 붙을 때만
  { label: '아이스박스 대회', pattern: /아이스\s*박스\s*(?:대회|경기|컵|리그|예선|본선|결승|준결승)/u, team: null, kind: 'match' },
  { label: '목동하키', pattern: /목동\s*하키/u, team: '퀸즈', kind: 'training' },
  // 블랙핑크가 강릉에 가서 2시간 훈련
  { label: '강릉 하키', pattern: /강릉\s*(?:아이스\s*)?하키/u, team: '블랙핑크', kind: 'training', minutes: 120 },
];

/** 제목에 있는 대회·리그 (없으면 null) */
export function tournamentOf(title: string): (TournamentRule & { start: number; end: number }) | null {
  let best: (TournamentRule & { start: number; end: number }) | null = null;
  for (const rule of TOURNAMENT_RULES) {
    const match = rule.pattern.exec(title);
    if (match && (!best || match.index < best.start)) best = { ...rule, start: match.index, end: match.index + match[0].length };
  }
  return best;
}

/** 하키 대회: '하키 대회'·'아이스박스 대회'·'레이디스컵 대회'의 대회는 빼는 말이 아니다 */
const HOCKEY_CUP_BEFORE = '(?<!(?:하키|hockey|아이스\\s*박스|레이디스\\s*컵|동천\\s*리그|비어\\s*리그|한돈\\s*배)\\s*)';

export const OTHER_SPORT = /축구|풋살|야구|농구|배구|테니스|골프|배드민턴|볼링|수영|탁구|마라톤|러닝|요가|필라테스|스키|보드(?!\s*(?:마카|플레이))|e스포츠|(?<![가-힣])롤(?![가-힣])|lol|쇼트트랙|피겨|컬링|클라이밍|등산|자전거|복싱|주짓수|태권도|유도|검도|필드\s*하키|롤러\s*하키|인라인\s*하키|에어\s*하키|플로어\s*볼|(?:air|field|roller|ball|floor)\s*hockey/iu;
export const NOT_HOCKEY = new RegExp(
  [
    // 대회 (체육대회·걷기대회·말하기대회…): 하키는 늘 '경기'·'게임'이라고 쓴다. '하키 대회'·'아이스박스 대회'는 하키
    `${HOCKEY_CUP_BEFORE}대회`,
    // 교회·종교
    '예배|교회|성경|찬양|기도|수련회|성당|미사|법회|구역\\s*모임|큐티',
    // 다른 훈련
    '\\bPT\\b|헬스|크로스핏|예비군|민방위|소방|대피|훈련소|훈련병|입소|면회',
    // 보러 가기
    '직관|관람|관전|중계|라이브|\\blive\\b|시청|응원|보러|보기|구경|올림픽(?!\\s*공원)|하이라이트|스트리밍|티켓|예매|NHL|KHL|AHL',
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
export const CALENDAR_HOCKEY = /하키|hockey|한돈배/iu;
/** 하키라는 걸 보여 주는 말 (팀 이름과 같이 있을 때) */
export const CUE_WORD = /^(?:훈련|경기|시합|연습|연습경기|친선|친선전|친선경기|자체전|청백전|미니게임|레슨|개인레슨|강습|예선|본선|결승|준결승|\d+강|\d+차전|원정|원정경기|홈경기|리그|토너먼트|정기전|정기훈련|스크리미지|드릴|vs\.?)$/iu;
/** 하키에서 같이 적는 말 (링크·시간·때) */
export const ALLOWED_WORD = new RegExp(
  `^(?:${[
    '팀|운동|링크|아이스링크|빙상장|빙상|아이스|지하|정기|번개|OB|YB|OB전|YB전|OBYB|첫째|둘째|셋째|넷째|매주|격주|새벽|아침|오전|낮|오후|저녁|밤|심야|주말|평일|첫|첫승|승|패|무|홈|어웨이|원정',
    '목동|태릉|잠실|롯데|롯데월드|탄천|의정부|과천|광명|분당|인천|선학|일산|고양|어울림|송도|동탄|수원|안양|성남|평촌|하남|구리|김포|용인|화성|오산|파주',
    '강릉|대구|부산|광주|대전|세종|창원|전주|청주|천안|아산|제주|김해|춘천|원주|고려대|연세대|광운대|한양대|서울대|성균관대',
    // 시간·날짜·점수
    '[\\d:：~\\-.]+|\\d+(?:회차|번째|시간|시|분|부|회|차)|\\d+시\\d+분|오전\\d+시|오후\\d+시|[월화수목금토일](?:요일)?|[월화수목금토일]요',
  ].join('|')})$`,
  'iu',
);
/** 훈련 항목 이름 ('퍽 핸들링'·'퍽핸들링' 모두) */
export const SKILL_TEXT = new RegExp(
  TRAINING_SKILLS.filter((skill) => skill.id !== 'other')
    .map((skill) => [...skill.label.replace(/\s+/gu, '')].join('\\s*'))
    .join('|'),
  'gu',
);
/** 하키에서만 쓰는 훈련 항목 (팀 이름 옆에 있으면 하키): '퀸즈 퍽 핸들링' */
export const HOCKEY_SKILL = /퍽\s*핸들링|슈팅|골리|페이스\s*오프|보드\s*플레이|포지셔닝|백\s*스케이팅|(?:인|아웃)사이드\s*엣지|모학/u;
/** 하키 말만 있는 제목이 되게 하는 말 ('훈련', '경기 3:2') */
export const GENERIC_TRIGGER = /^(?:훈련|경기|시합|연습경기|친선전|친선경기|자체전|청백전|정기전|정기훈련)$/u;

/** 시각(19:00·21:30)이 아닌 점수 (3:0, 2:10) */
const SCORE_ANY = new RegExp(`(?<![\\d:])(${SCORE_NUMBER})\\s*(?::|：|대)\\s*(${SCORE_NUMBER})(?![\\d:])(?!\\s*(?:레슨|강습|코칭|수업|과외|훈련|상담|면담|피티|PT))`, 'giu');
export function hasScore(text: string): boolean {
  // 0으로 시작하는 두 자리(9:00·09:30)는 시각이라 점수가 아니다. 19:30처럼 시각으로 흔한 모양도 하키를 가리는 데는 쓰지 않는다
  for (const match of text.matchAll(SCORE_ANY)) {
    const left = Number(match[1]);
    const right = match[2] ?? '';
    const looksLikeClock = right.length === 2 && ['00', '10', '15', '20', '30', '40', '45', '50'].includes(right) && left >= 5 && left <= 23;
    if (!looksLikeClock && left <= 30 && Number(right) <= 30) return true;
  }
  return false;
}

/** 괄호 안 개인 메모를 뗀다: '퀸즈 3(팬츠!!!)' → '퀸즈 3' (하키인지 볼 때만) */
export function withoutBracketMemo(text: string): string {
  return text.replace(/[(（[][^)）\]]*[)）\]]?/gu, ' ');
}

export function wordsOf(text: string): string[] {
  return text.split(/[\s,·()[\]/|!?~]+/u).filter(Boolean);
}

export function isAllowedWord(word: string): boolean {
  return CUE_WORD.test(word) || ALLOWED_WORD.test(word);
}

/** 하키와 상관없는 일정인지 (어디서 왔든 무조건 뺀다) */
/** 가족의 하키 (아들 하키 훈련 등): 내 기록이 아니다 */
export const FAMILY_WORD = /^(?:아들|딸|아이|애들|조카|동생|남편|아내|와이프|애기|아기)(?:이|의|네|랑|과|와|이랑)?$/u;

/** 보는 일정(관람·직관·중계·라이브·올림픽 하키…): 내가 운동한 게 아니라 애매한 일정·빠진 일정에도 올리지 않는다 */
const WATCH_WORD = /관람|관전|직관|중계|라이브|\blive\b|시청|응원|보러|구경|올림픽(?!\s*공원)|하이라이트|스트리밍|NHL|KHL|AHL/iu;
/** 직접 한 운동이라는 말 ('하키 훈련 후 올림픽 응원'은 보는 일정만은 아니다) */
const EXERCISE_WORD = /훈련|연습|레슨|강습/u;
export function watchingOnly(rawTitle: string): boolean {
  const title = spaceOut(rawTitle);
  return WATCH_WORD.test(title) && !EXERCISE_WORD.test(title);
}

/** 일정을 뺀 까닭이 된 말 (없으면 null) */
export function excludeReason(rawTitle: string): string | null {
  const title = spaceOut(rawTitle);
  const hit = OTHER_SPORT.exec(title) ?? NOT_HOCKEY.exec(title);
  if (hit) return hit[0].trim();
  return wordsOf(title).find((word) => FAMILY_WORD.test(word)) ?? null;
}

export function excludedTitle(rawTitle: string): boolean {
  const title = spaceOut(rawTitle);
  return OTHER_SPORT.test(title) || NOT_HOCKEY.test(title) || wordsOf(title).some((word) => FAMILY_WORD.test(word));
}


/** 팀 이름 없이 하키 말만 있는 제목인지 ('훈련', '경기 3:2', '훈련 목동'). '걷기 대회', '노래 경기'는 아니다 */
export function genericOnly(rawTitle: string): boolean {
  const words = wordsOf(spaceOut(rawTitle).replace(SKILL_TEXT, ' '));
  return words.some((word) => GENERIC_TRIGGER.test(word)) && words.every(isAllowedWord);
}

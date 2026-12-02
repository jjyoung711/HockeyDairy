import { nextTeamColor } from './teamColors';
import { nextTeamIcon, type TeamIconId } from './teamIcons';
import type { Team, TeamInput } from './types';
import { nameKey } from '../utils/text';
import { findTeamPreset } from './teamPresets';

/**
 * 이전 기록 복원에서 처음 보는 팀을 만들 때, 이름을 보고 어울리는 아이콘·색을 고른다.
 * (예: 베어스 → 곰, 이글스 → 독수리, 블랙핑크 → 분홍)
 */

/** 앞에 있는 것부터 본다 (블루이글스는 '블루'보다 '이글'이 먼저) */
const ICON_WORDS: readonly [TeamIconId, RegExp][] = [
  ['bear', /베어|곰|bear|grizzl|그리즐리|판다|panda/iu],
  ['tiger', /타이거|호랑|tiger/iu],
  ['eagle', /이글|독수리|eagle|호크|hawk|팰컨|falcon/iu],
  ['wolf', /울프|늑대|wolf|코요테|coyote|폭스|fox|여우/iu],
  ['lion', /라이언|사자|lion|레오|leo/iu],
  ['shark', /샤크|상어|shark/iu],
  ['penguin', /펭귄|penguin/iu],
  ['bee', /벌|bee|호넷|hornet|스팅|sting/iu],
  ['bird', /버드|bird|윙즈|wings|레이븐|raven|크로우|crow|피닉스|phoenix|오리|duck|덕스/iu],
  ['cat', /캣|고양이|cat|팬서|panther|재규어|jaguar|퓨마|puma|링스|lynx|레오파드/iu],
  ['dog', /도그|dog|강아지|퍼피|puppy|불독|bulldog/iu],
  ['rabbit', /래빗|토끼|rabbit|버니|bunny/iu],
  ['bolt', /볼트|bolt|번개|썬더|선더|thunder|라이트닝|lightning|스톰|storm/iu],
  ['crown', /퀸|킹|queen|king|크라운|crown|로열|로얄|royal|프린세스|princess/iu],
  ['star', /스타|star/iu],
  ['fire', /파이어|fire|불꽃|플레임|flame|블레이즈|blaze|로켓|rocket|히트|heat/iu],
  ['snow', /스노우|snow|아이스|ice|프로스트|frost|블리자드|blizzard|화이트|white|눈꽃/iu],
  ['water', /웨이브|wave|오션|ocean|마린|marine|아쿠아|aqua|sea/iu],
  ['sun', /썬|선샤인|sun|솔라|solar/iu],
  ['moon', /moon|루나|luna/iu],
  ['flower', /플라워|flower|꽃|로즈|rose|블로섬|blossom/iu],
  ['clover', /클로버|clover|럭키|lucky/iu],
  ['heart', /핑크|pink|하트|heart|러브|love|걸|girl|크러쉬|크러시|crush/iu],
];

const COLOR_WORDS: readonly [string, RegExp][] = [
  ['#ee7fac', /핑크|pink|분홍/iu],
  ['#257de0', /블루|blue|파랑|스카이|sky/iu],
  ['#ec4647', /레드|red|빨강|크림슨/iu],
  ['#008a17', /그린|green|초록/iu],
  ['#f2a600', /옐로|yellow|노랑|골드|gold|선샤인/iu],
  ['#f47230', /오렌지|orange|주황/iu],
  ['#6a4ce2', /퍼플|purple|보라|바이올렛|violet/iu],
  ['#1f2329', /블랙|black|검정/iu],
];

/** '팀 미정' 팀: 팀 이름을 모르는 기록을 모으는 곳 */
export const UNDECIDED_TEAM_NAME = '팀 미정';
const UNDECIDED_COLOR = '#8a94a6';

export function isUndecidedTeamName(name: string): boolean {
  return nameKey(name) === nameKey(UNDECIDED_TEAM_NAME);
}

export function guessTeamIcon(name: string, usedIcons: readonly string[]): TeamIconId {
  return ICON_WORDS.find(([, pattern]) => pattern.test(name))?.[0] ?? nextTeamIcon(usedIcons);
}

export function guessTeamColor(name: string, usedColors: readonly string[]): string {
  return COLOR_WORDS.find(([, pattern]) => pattern.test(name))?.[0] ?? nextTeamColor(usedColors);
}

/** 이름에 맞는 새 팀 (아직 저장 전) */
export function guessTeamInput(name: string, existing: readonly Pick<Team, 'icon' | 'color'>[], defaultMinutes: number): TeamInput {
  if (isUndecidedTeamName(name)) return { name: UNDECIDED_TEAM_NAME, color: UNDECIDED_COLOR, icon: 'circle', defaultMinutes };
  return {
    name,
    icon: guessTeamIcon(name, existing.map((team) => team.icon)),
    color: guessTeamColor(name, existing.map((team) => team.color)),
    // 블랙핑크·퀸즈 80분, 캐피탈스 120분처럼 팀마다 정해 둔 훈련 시간
    defaultMinutes: findTeamPreset(name)?.defaultMinutes ?? defaultMinutes,
  };
}

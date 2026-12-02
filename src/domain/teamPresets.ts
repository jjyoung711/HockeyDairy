import type { TeamIconId } from './teamIcons';
import { nameKey } from '../utils/text';

export interface TeamPreset {
  name: string;
  icon: TeamIconId;
  color: string;
  /** 이 팀 훈련의 기본 시간(분). 없으면 앱 기본값 */
  defaultMinutes?: number;
}

/**
 * 팀 이름 입력에서 항상 눌러서 고를 수 있는 기본 선택지와 그 팀의 기본 아이콘·색.
 * (블랙핑크 = 분홍 하트. 나머지도 팀마다 겹치지 않게 정해 두고, 등록할 때 바꿀 수 있다)
 */
export const TEAM_PRESETS: readonly TeamPreset[] = [
  { name: '블랙핑크', icon: 'heart', color: '#ee7fac', defaultMinutes: 80 },
  { name: '볼트', icon: 'triangle', color: '#257de0' },
  { name: '엘랑', icon: 'diamond', color: '#008a17' },
  { name: '캐피탈스', icon: 'circle', color: '#1f2329', defaultMinutes: 120 },
  { name: '퀸즈', icon: 'crown', color: '#6a4ce2', defaultMinutes: 80 },
];

export function findTeamPreset(name: string): TeamPreset | undefined {
  const key = nameKey(name);
  return key ? TEAM_PRESETS.find((preset) => nameKey(preset.name) === key) : undefined;
}

/** 팀을 한눈에 구분하는 아이콘. 도형은 팀 색으로 칠하고, 자연·동물은 그림 문자(이모지) 그대로 쓴다. */
export type TeamShapeIconId = 'heart' | 'triangle' | 'diamond' | 'circle' | 'square' | 'star' | 'bolt' | 'crown';
export type TeamPictureIconId =
  | 'fire'
  | 'water'
  | 'tree'
  | 'flower'
  | 'clover'
  | 'sun'
  | 'moon'
  | 'snow'
  | 'tiger'
  | 'bear'
  | 'rabbit'
  | 'dog'
  | 'cat'
  | 'lion'
  | 'wolf'
  | 'bee'
  | 'bird'
  | 'eagle'
  | 'penguin'
  | 'shark';
export type TeamIconId = TeamShapeIconId | TeamPictureIconId;

export type TeamIconGroup = 'shape' | 'nature' | 'animal';

export interface TeamIconOption {
  id: TeamIconId;
  label: string;
  group: TeamIconGroup;
  /** 자연·동물: 그대로 보여줄 그림 문자 */
  emoji?: string;
}

export const TEAM_ICON_GROUP_LABELS: Record<TeamIconGroup, string> = {
  shape: '도형',
  nature: '자연',
  animal: '동물',
};

/** 고르는 화면의 순서이자, 새 팀에 비어 있는 아이콘을 배정하는 순서 */
export const TEAM_ICONS: readonly TeamIconOption[] = [
  { id: 'heart', label: '하트', group: 'shape' },
  { id: 'triangle', label: '세모', group: 'shape' },
  { id: 'diamond', label: '다이아몬드', group: 'shape' },
  { id: 'circle', label: '동그라미', group: 'shape' },
  { id: 'square', label: '네모', group: 'shape' },
  { id: 'star', label: '별', group: 'shape' },
  { id: 'bolt', label: '번개', group: 'shape' },
  { id: 'crown', label: '왕관', group: 'shape' },
  { id: 'fire', label: '불', group: 'nature', emoji: '🔥' },
  { id: 'water', label: '물', group: 'nature', emoji: '💧' },
  { id: 'tree', label: '나무', group: 'nature', emoji: '🌳' },
  { id: 'flower', label: '꽃', group: 'nature', emoji: '🌸' },
  { id: 'clover', label: '클로버', group: 'nature', emoji: '🍀' },
  { id: 'sun', label: '해', group: 'nature', emoji: '☀️' },
  { id: 'moon', label: '달', group: 'nature', emoji: '🌙' },
  { id: 'snow', label: '눈송이', group: 'nature', emoji: '❄️' },
  { id: 'tiger', label: '호랑이', group: 'animal', emoji: '🐯' },
  { id: 'bear', label: '곰', group: 'animal', emoji: '🐻' },
  { id: 'rabbit', label: '토끼', group: 'animal', emoji: '🐰' },
  { id: 'dog', label: '강아지', group: 'animal', emoji: '🐶' },
  { id: 'cat', label: '고양이', group: 'animal', emoji: '🐱' },
  { id: 'lion', label: '사자', group: 'animal', emoji: '🦁' },
  { id: 'wolf', label: '늑대', group: 'animal', emoji: '🐺' },
  { id: 'bee', label: '벌', group: 'animal', emoji: '🐝' },
  { id: 'bird', label: '새', group: 'animal', emoji: '🐦' },
  { id: 'eagle', label: '독수리', group: 'animal', emoji: '🦅' },
  { id: 'penguin', label: '펭귄', group: 'animal', emoji: '🐧' },
  { id: 'shark', label: '상어', group: 'animal', emoji: '🦈' },
];

const ICONS_BY_ID: ReadonlyMap<string, TeamIconOption> = new Map(TEAM_ICONS.map((icon) => [icon.id, icon]));

export function isTeamIcon(value: unknown): value is TeamIconId {
  return typeof value === 'string' && ICONS_BY_ID.has(value);
}

export function teamIconOption(id: TeamIconId): TeamIconOption {
  return ICONS_BY_ID.get(id) ?? (TEAM_ICONS[0] as TeamIconOption);
}

export function teamIconLabel(id: TeamIconId): string {
  return teamIconOption(id).label;
}

/** 아직 쓰지 않은 아이콘을 순서대로. 모두 쓰였으면 처음부터 다시 */
export function nextTeamIcon(usedIcons: readonly string[]): TeamIconId {
  const used = new Set(usedIcons);
  const unused = TEAM_ICONS.find((icon) => !used.has(icon.id));
  if (unused) return unused.id;
  return TEAM_ICONS[usedIcons.length % TEAM_ICONS.length]?.id ?? 'circle';
}

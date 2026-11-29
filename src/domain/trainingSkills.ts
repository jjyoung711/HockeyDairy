import type { SkillId } from './types';

export interface TrainingSkill {
  id: SkillId;
  label: string;
}

/** 표시 순서 (기록 화면·통계 공통) */
export const TRAINING_SKILLS: readonly TrainingSkill[] = [
  { id: 'insideEdge', label: '인사이드 엣지' },
  { id: 'outsideEdge', label: '아웃사이드 엣지' },
  { id: 'turn', label: '턴' },
  { id: 'stop', label: '스탑' },
  { id: 'start', label: '스타트' },
  { id: 'pivot', label: '피벗' },
  { id: 'skating', label: '스케이팅' },
  { id: 'backSkating', label: '백스케이팅' },
  { id: 'puckHandling', label: '퍽 핸들링' },
  { id: 'positioning', label: '포지셔닝' },
  { id: 'boardPlay', label: '보드 플레이' },
  { id: 'faceoff', label: '페이스오프' },
  { id: 'shooting', label: '슈팅' },
  { id: 'goalie', label: '골리' },
  { id: 'miniGame', label: '미니게임' },
  { id: 'offIce', label: '오프아이스' },
  { id: 'conditioning', label: '체력훈련' },
  { id: 'mohak', label: '모학' },
  { id: 'stretching', label: '스트레칭' },
  { id: 'warmup', label: '웜업' },
  { id: 'other', label: '기타' },
];

/**
 * 예전 버전의 훈련 항목 → 지금 항목. 저장된 기록·백업을 읽을 때 옮긴다.
 * (같은 항목으로 모이는 시간은 더한다)
 */
export const LEGACY_SKILL_IDS: Readonly<Record<string, SkillId>> = {
  outsideTurn: 'turn',
  insideTurn: 'turn',
  punchTurn: 'turn',
  stickHandling: 'puckHandling',
  practiceGame: 'miniGame',
};

export const SKILL_IDS: readonly SkillId[] = TRAINING_SKILLS.map((skill) => skill.id);

const SKILL_ID_SET: ReadonlySet<string> = new Set(SKILL_IDS);

export function isSkillId(value: unknown): value is SkillId {
  return typeof value === 'string' && SKILL_ID_SET.has(value);
}

export function skillLabel(id: SkillId): string {
  return TRAINING_SKILLS.find((skill) => skill.id === id)?.label ?? id;
}

export const UNCLASSIFIED_LABEL = '미분류 시간';

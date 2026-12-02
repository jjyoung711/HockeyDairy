import { personalFields } from './appDataSchema';
import type { HockeyRecord, RecordId, RecordInput, SkillMinutes } from './types';
import { SKILL_IDS } from './trainingSkills';
import { normalizeMemo, normalizeName } from '../utils/text';

export interface RecordMeta {
  id: RecordId;
  createdAt: string;
  updatedAt: string;
}

/** 알려진 기술만, 정해진 순서로, 정수 분으로 정리한다. */
export function canonicalSkillMinutes(skillMinutes: SkillMinutes): SkillMinutes {
  const result: SkillMinutes = {};
  for (const id of SKILL_IDS) {
    const value = skillMinutes[id];
    if (typeof value === 'number' && Number.isFinite(value)) result[id] = Math.max(0, Math.round(value));
  }
  return result;
}

/**
 * 입력값을 종류에 맞는 기록 객체로 만든다.
 * 종류마다 정해진 필드만 넣으므로 훈련·경기 필드가 섞여 저장되지 않는다.
 */
export function buildRecord(input: RecordInput, meta: RecordMeta): HockeyRecord {
  const common = {
    id: meta.id,
    date: input.date,
    teamId: input.teamId,
    totalMinutes: Math.round(input.totalMinutes),
  };
  switch (input.kind) {
    case 'training':
      return {
        ...common,
        kind: 'training',
        skillMinutes: canonicalSkillMinutes(input.skillMinutes),
        memo: normalizeMemo(input.memo),
        createdAt: meta.createdAt,
        updatedAt: meta.updatedAt,
      };
    case 'match':
      return {
        ...common,
        kind: 'match',
        opponentName: normalizeName(input.opponentName),
        myScore: input.myScore,
        opponentScore: input.opponentScore,
        ...personalFields(input.myGoals, input.myPenalties),
        memo: normalizeMemo(input.memo),
        createdAt: meta.createdAt,
        updatedAt: meta.updatedAt,
      };
  }
}

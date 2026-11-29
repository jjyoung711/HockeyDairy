import type { Minutes, SkillMinutes } from './types';

export interface TrainingAllocation {
  totalMinutes: Minutes;
  allocatedMinutes: Minutes;
  /** 총 시간 - 세부 합계 (0 이상). 저장하지 않고 항상 계산한다. */
  unclassifiedMinutes: Minutes;
  /** 세부 합계가 총 시간을 넘은 분 */
  overMinutes: Minutes;
}

export function sumSkillMinutes(skillMinutes: SkillMinutes): Minutes {
  let sum = 0;
  for (const value of Object.values(skillMinutes)) {
    if (typeof value === 'number' && Number.isFinite(value)) sum += value;
  }
  return sum;
}

export function getTrainingAllocation(totalMinutes: Minutes, skillMinutes: SkillMinutes): TrainingAllocation {
  const allocatedMinutes = sumSkillMinutes(skillMinutes);
  const difference = totalMinutes - allocatedMinutes;
  return {
    totalMinutes,
    allocatedMinutes,
    unclassifiedMinutes: Math.max(0, difference),
    overMinutes: Math.max(0, -difference),
  };
}

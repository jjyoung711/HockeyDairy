import type { HockeyRecord } from './types';

/**
 * 하키 성장: 실제로 탄 시간 60분마다 1 XP, 100 XP마다 한 단계 (8단계).
 * 분을 모든 날짜·팀에 걸쳐 먼저 더한 뒤 나누므로 남은 분은 다음 운동으로 이월된다.
 * 이 앱의 기록은 모두 '참석해서 끝낸' 훈련·경기다 (예정·취소·불참 상태가 없고, 시간은 1분 이상 필수).
 */
export const XP_MINUTES = 60;
export const XP_PER_LEVEL = 100;
export const MAX_LEVEL = 8;

export const LEVEL_NAMES = ['하키 아기', '하키 어린이', '하키 청소년', '하키 어른', '하키 중년', '하키 장년', '하키 어르신', '하키 선인'] as const;

export interface HockeyLevel {
  totalMinutes: number;
  xp: number;
  level: number;
  name: string;
  /** 이 단계에서 모은 XP (0~99). 마지막 단계는 100 */
  inLevel: number;
  /** 0~100 */
  percent: number;
  max: boolean;
  nextName: string | null;
  toNext: number;
}

/** 기록으로 쓸 수 있는 시간인지 (시간 미상·잘못된 값 제외) */
function playedMinutes(record: HockeyRecord): number {
  const minutes = record.totalMinutes;
  return Number.isFinite(minutes) && minutes > 0 ? Math.floor(minutes) : 0;
}

export function totalPlayedMinutes(records: readonly HockeyRecord[]): number {
  return records.reduce((sum, record) => sum + playedMinutes(record), 0);
}

export function levelFromXp(xp: number, totalMinutes = xp * XP_MINUTES): HockeyLevel {
  const level = Math.min(MAX_LEVEL, Math.floor(xp / XP_PER_LEVEL) + 1);
  const max = level === MAX_LEVEL;
  const inLevel = max ? XP_PER_LEVEL : xp % XP_PER_LEVEL;
  return {
    totalMinutes,
    xp,
    level,
    name: LEVEL_NAMES[level - 1] as string,
    inLevel,
    percent: max ? 100 : inLevel,
    max,
    nextName: max ? null : (LEVEL_NAMES[level] as string),
    toNext: max ? 0 : XP_PER_LEVEL - inLevel,
  };
}

export function hockeyLevel(records: readonly HockeyRecord[]): HockeyLevel {
  const totalMinutes = totalPlayedMinutes(records);
  return levelFromXp(Math.floor(totalMinutes / XP_MINUTES), totalMinutes);
}

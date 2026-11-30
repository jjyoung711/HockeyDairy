import type { RecordKind } from './types';

export const RECORD_KINDS: readonly RecordKind[] = ['training', 'match'];

export const RECORD_KIND_LABELS: Record<RecordKind, string> = {
  training: '훈련',
  match: '경기',
};

export function isRecordKind(value: unknown): value is RecordKind {
  return value === 'training' || value === 'match';
}

/** 경기는 거의 늘 1시간: 새 경기 기록·시간 없는 경기 줄의 기본 시간 */
export const MATCH_DEFAULT_MINUTES = 60;
/** 상대 팀을 몰라 비워 둔 경기 (이전 기록 복원에서) */
export const UNKNOWN_OPPONENT = '상대 미정';

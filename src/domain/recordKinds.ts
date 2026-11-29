import type { RecordKind } from './types';

export const RECORD_KINDS: readonly RecordKind[] = ['training', 'match'];

export const RECORD_KIND_LABELS: Record<RecordKind, string> = {
  training: '훈련',
  match: '경기',
};

export function isRecordKind(value: unknown): value is RecordKind {
  return value === 'training' || value === 'match';
}

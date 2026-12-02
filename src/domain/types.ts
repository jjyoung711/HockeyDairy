import type { LocalDateKey } from '../utils/localDate';
import type { TeamIconId } from './teamIcons';

export type TeamId = string;
export type RecordId = string;
/** 정수 분 */
export type Minutes = number;

export type RecordKind = 'training' | 'match';

export type SkillId =
  | 'insideEdge'
  | 'outsideEdge'
  | 'turn'
  | 'stop'
  | 'start'
  | 'pivot'
  | 'boardPlay'
  | 'faceoff'
  | 'offIce'
  | 'conditioning'
  | 'mohak'
  | 'skating'
  | 'backSkating'
  | 'puckHandling'
  | 'positioning'
  | 'shooting'
  | 'goalie'
  | 'miniGame'
  | 'stretching'
  | 'warmup'
  | 'other';

/** 체크한 기술만 키로 가진다. 값이 0이면 "체크했지만 시간 미배분". */
export type SkillMinutes = Partial<Record<SkillId, Minutes>>;

export interface UserProfile {
  name: string;
}

export interface Team {
  id: TeamId;
  name: string;
  /** #rrggbb */
  color: string;
  /** 달력 등에서 팀을 한눈에 구분하는 모양 (색은 color) */
  icon: TeamIconId;
  /** 한 번 운동할 때의 기본 소요 시간 */
  defaultMinutes: Minutes;
  /** false면 활동 목록에서 숨김. 기록과 통계는 유지된다. */
  active: boolean;
  createdAt: string;
}

interface RecordBase {
  id: RecordId;
  date: LocalDateKey;
  teamId: TeamId;
  /** 그날의 실제 총 운동 시간. 통계의 전체 시간은 이 값만 더한다. */
  totalMinutes: Minutes;
  memo: string;
  createdAt: string;
  updatedAt: string;
}

export interface TrainingRecord extends RecordBase {
  kind: 'training';
  skillMinutes: SkillMinutes;
}

export interface MatchRecord extends RecordBase {
  kind: 'match';
  opponentName: string;
  /** 점수는 선택: 둘 다 있거나 둘 다 null (모르면 비워 둔다) */
  myScore: number | null;
  opponentScore: number | null;
  /** 내가 넣은 골 수 (없으면 0) */
  myGoals?: number;
  /** 내가 받은 페널티 수 (없으면 0) */
  myPenalties?: number;
}

/** 판별 유니온: kind에 따라 허용되는 필드가 정해진다. 승패·미분류 시간은 저장하지 않고 계산한다. */
export type HockeyRecord = TrainingRecord | MatchRecord;

export const APP_SCHEMA_VERSION = 1 as const;

export interface AppData {
  schemaVersion: typeof APP_SCHEMA_VERSION;
  onboarded: boolean;
  user: UserProfile;
  teams: Team[];
  records: HockeyRecord[];
}

export interface TeamInput {
  name: string;
  color: string;
  icon: TeamIconId;
  defaultMinutes: Minutes;
}

interface RecordInputBase {
  date: LocalDateKey;
  teamId: TeamId;
  totalMinutes: Minutes;
  memo: string;
}

export interface TrainingRecordInput extends RecordInputBase {
  kind: 'training';
  skillMinutes: SkillMinutes;
}

export interface MatchRecordInput extends RecordInputBase {
  kind: 'match';
  opponentName: string;
  /** 점수는 선택: 둘 다 있거나 둘 다 null (모르면 비워 둔다) */
  myScore: number | null;
  opponentScore: number | null;
  /** 내가 넣은 골 수 (없으면 0) */
  myGoals?: number;
  /** 내가 받은 페널티 수 (없으면 0) */
  myPenalties?: number;
}

/** 폼이 저장을 요청할 때 넘기는 값. 선택한 종류의 필드만 담는다. */
export type RecordInput = TrainingRecordInput | MatchRecordInput;

export function isMatchRecord(record: HockeyRecord): record is MatchRecord {
  return record.kind === 'match';
}

export function emptyAppData(): AppData {
  return { schemaVersion: APP_SCHEMA_VERSION, onboarded: false, user: { name: '' }, teams: [], records: [] };
}

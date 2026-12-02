import { createContext, useContext } from 'react';
import type { AppData, HockeyRecord, RecordId, RecordInput, Team, TeamId, TeamInput } from '../domain/types';

export type ActionResult<T = void> = { ok: true; value: T } | { ok: false; error: string };

export interface HockeyDataActions {
  completeOnboarding(input: { name: string; teams: TeamInput[] }): Promise<ActionResult>;
  updateUserName(name: string): Promise<ActionResult>;
  addTeam(input: TeamInput): Promise<ActionResult<Team>>;
  updateTeam(teamId: TeamId, input: TeamInput & { active: boolean }): Promise<ActionResult<Team>>;
  setTeamActive(teamId: TeamId, active: boolean): Promise<ActionResult<Team>>;
  saveRecord(recordId: RecordId, input: RecordInput): Promise<ActionResult<{ record: HockeyRecord; created: boolean }>>;
  deleteRecord(recordId: RecordId): Promise<ActionResult<HockeyRecord>>;
  /** 붙여 넣은 이전 기록을 한 번에 추가 (처음 보는 팀도 같이 만든다) */
  importRecords(inputs: readonly RecordInput[], newTeams?: readonly (TeamInput & { id: TeamId })[]): Promise<ActionResult<{ records: HockeyRecord[]; teams: Team[] }>>;
  /** 여러 기록 삭제 (붙여 넣기 되돌리기) */
  deleteRecords(recordIds: readonly RecordId[], teamIds?: readonly TeamId[]): Promise<ActionResult<number>>;
  /** 팀 미정 기록을 한 번에 한 팀으로 (없는 팀이면 새로 만든다) */
  moveTeamRecords(fromTeamIds: readonly TeamId[], target: { teamId: TeamId } | { input: TeamInput }): Promise<ActionResult<{ team: Team; moved: number }>>;
  /** 검증을 마친 백업 데이터로 전체 교체 */
  replaceAllData(data: AppData): Promise<ActionResult>;
  /** 이 기기의 데이터를 모두 지우고 최초 등록 상태로 되돌린다. */
  resetAllData(): Promise<ActionResult>;
}

export interface HockeyDataContextValue {
  /** 'loading' 동안에는 기록 유무를 판단하지 않는다. */
  status: 'loading' | 'ready';
  data: AppData;
  /** false면 새로고침 시 데이터가 사라질 수 있는 환경 */
  storagePersistent: boolean;
  /** 저장소를 읽다 생긴 문제 안내 (한 번만 보여준다) */
  loadNotice: string | null;
  dismissLoadNotice(): void;
  actions: HockeyDataActions;
}

export const HockeyDataContext = createContext<HockeyDataContextValue | null>(null);

export function useHockeyData(): HockeyDataContextValue {
  const value = useContext(HockeyDataContext);
  if (!value) throw new Error('useHockeyData는 HockeyDataProvider 안에서만 사용할 수 있어요.');
  return value;
}

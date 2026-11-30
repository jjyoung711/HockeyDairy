import { UNKNOWN_OPPONENT } from '../domain/recordKinds';
import type { AppData, HockeyRecord, RecordId, Team, TeamId } from '../domain/types';
import { isMatchRecord } from '../domain/types';
import { monthKeyOfDate, yearOfDateKey, type LocalDateKey, type YearMonthKey } from '../utils/localDate';
import { nameKey } from '../utils/text';

/** 저장된 데이터에서 화면에 필요한 값을 꺼내는 조회 함수 (계산 없이 조회·정렬만) */

export function compareRecordsInDay(a: HockeyRecord, b: HockeyRecord): number {
  return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
}

export function selectActiveTeams(data: AppData): Team[] {
  return data.teams.filter((team) => team.active);
}

export function selectHiddenTeams(data: AppData): Team[] {
  return data.teams.filter((team) => !team.active);
}

export function selectTeamById(data: AppData, teamId: TeamId): Team | undefined {
  return data.teams.find((team) => team.id === teamId);
}

export function selectTeamsById(data: AppData): ReadonlyMap<TeamId, Team> {
  return new Map(data.teams.map((team) => [team.id, team]));
}

export function selectRecordById(data: AppData, recordId: RecordId): HockeyRecord | undefined {
  return data.records.find((record) => record.id === recordId);
}

export function selectRecordsOnDate(data: AppData, date: LocalDateKey): HockeyRecord[] {
  return data.records.filter((record) => record.date === date).sort(compareRecordsInDay);
}

/** 달력용: 해당 월의 기록을 날짜별로 묶는다. */
export function selectRecordsByDateInMonth(data: AppData, month: YearMonthKey): ReadonlyMap<LocalDateKey, HockeyRecord[]> {
  const grouped = new Map<LocalDateKey, HockeyRecord[]>();
  for (const record of data.records) {
    if (monthKeyOfDate(record.date) !== month) continue;
    const list = grouped.get(record.date);
    if (list) list.push(record);
    else grouped.set(record.date, [record]);
  }
  for (const list of grouped.values()) list.sort(compareRecordsInDay);
  return grouped;
}

export function selectRecordYears(data: AppData): number[] {
  return [...new Set(data.records.map((record) => yearOfDateKey(record.date)))].sort((a, b) => a - b);
}

/** 새 기록에는 활동 중인 팀만, 기존 기록 수정 시에는 그 기록의 숨긴 팀도 포함한다. */
export function selectTeamsForRecordForm(data: AppData, currentTeamId?: TeamId | null): Team[] {
  return data.teams.filter((team) => team.active || team.id === currentTeamId);
}

function recentUniqueNames(records: readonly HockeyRecord[], pick: (record: HockeyRecord) => string | null): string[] {
  const sorted = [...records].sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt));
  const seen = new Set<string>();
  const names: string[] = [];
  for (const record of sorted) {
    const name = pick(record);
    if (!name) continue;
    const key = nameKey(name);
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(name);
  }
  return names;
}

/** 이전에 입력한 상대 팀 (최근 순, 같은 이름은 하나만) */
export function selectOpponentNames(data: AppData): string[] {
  return recentUniqueNames(data.records, (record) => (isMatchRecord(record) && record.opponentName !== UNKNOWN_OPPONENT ? record.opponentName : null));
}

export function countRecordsByTeam(data: AppData): ReadonlyMap<TeamId, number> {
  const counts = new Map<TeamId, number>();
  for (const record of data.records) counts.set(record.teamId, (counts.get(record.teamId) ?? 0) + 1);
  return counts;
}

import { useMemo } from 'react';
import type { MatchTeamFilter } from '../../../domain/statisticsFilters';
import { isMatchRecord } from '../../../domain/types';
import { useHockeyData } from '../../../state/useHockeyData';
import { currentYear } from '../../../utils/localDate';
import { aggregateStatistics, availableYears } from '../utils/aggregateStatistics';

/** 저장된 기록과 선택한 연도·필터를 집계 함수에 연결하고 결과를 돌려준다. */
export function useStatistics({ year, matchTeam }: { year: number; matchTeam: MatchTeamFilter }) {
  const { data } = useHockeyData();
  const thisYear = currentYear();

  const result = useMemo(
    () => aggregateStatistics({ records: data.records, teams: data.teams, year, matchTeam }),
    [data.records, data.teams, year, matchTeam],
  );
  const years = useMemo(() => availableYears(data.records, thisYear), [data.records, thisYear]);
  // 내 팀 필터 후보: 활동 중인 팀 + 경기 기록이 있는 숨긴 팀
  const matchTeamOptions = useMemo(
    () => data.teams.filter((team) => team.active || data.records.some((record) => isMatchRecord(record) && record.teamId === team.id)),
    [data.teams, data.records],
  );

  return { result, years, matchTeamOptions };
}

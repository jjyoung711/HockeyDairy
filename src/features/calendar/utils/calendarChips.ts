import type { HockeyRecord, RecordKind, Team, TeamId } from '../../../domain/types';
import { getMatchResultOrNull, MATCH_RESULT_LABELS, type MatchResult } from '../../../domain/matchResult';
import { RECORD_KIND_LABELS } from '../../../domain/recordKinds';
import type { TeamIconId } from '../../../domain/teamIcons';
import type { LocalDateKey } from '../../../utils/localDate';

/** 달력 칸에 보여줄 기록 요약. 칸 컴포넌트가 계산하지 않도록 상위에서 날짜별로 만들어 전달한다. */
export interface CalendarChip {
  recordId: string;
  teamName: string;
  teamColor: string;
  teamIcon: TeamIconId;
  kind: RecordKind;
  minutes: number;
  result: MatchResult | null;
  score: string | null;
  description: string;
}

export function buildCalendarChips(
  recordsByDate: ReadonlyMap<LocalDateKey, HockeyRecord[]>,
  teamsById: ReadonlyMap<TeamId, Team>,
): ReadonlyMap<LocalDateKey, CalendarChip[]> {
  const result = new Map<LocalDateKey, CalendarChip[]>();
  for (const [date, records] of recordsByDate) {
    result.set(
      date,
      records.map((record) => {
        const team = teamsById.get(record.teamId);
        const teamName = team?.name ?? '알 수 없는 팀';
        if (record.kind === 'training') {
          return {
            recordId: record.id,
            teamName,
            teamColor: team?.color ?? '#a2aab8',
            teamIcon: team?.icon ?? 'circle',
            kind: record.kind,
            minutes: record.totalMinutes,
            result: null,
            score: null,
            description: `${teamName} 훈련 ${record.totalMinutes}분`,
          };
        }
        const outcome = getMatchResultOrNull(record.myScore, record.opponentScore);
        const score = outcome ? `${record.myScore}:${record.opponentScore}` : null;
        return {
          recordId: record.id,
          teamName,
          teamColor: team?.color ?? '#a2aab8',
          teamIcon: team?.icon ?? 'circle',
          kind: record.kind,
          minutes: record.totalMinutes,
          result: outcome,
          score,
          description: outcome
            ? `${teamName} ${RECORD_KIND_LABELS[record.kind]} ${MATCH_RESULT_LABELS[outcome]} ${record.myScore} 대 ${record.opponentScore}`
            : `${teamName} ${RECORD_KIND_LABELS[record.kind]} ${record.totalMinutes}분 (점수 없음)`,
        };
      }),
    );
  }
  return result;
}

import type { MatchTeamFilter } from '../../../domain/statisticsFilters';
import type { Team } from '../../../domain/types';
import type { MatchStatisticsResult } from '../utils/aggregateStatistics';
import { MatchFilters } from './MatchFilters';
import { MatchHistoryList } from './MatchHistoryList';
import { MatchOverview } from './MatchOverview';
import { OpponentStats } from './OpponentStats';
import '../statistics.css';

interface MatchStatsSectionProps {
  result: MatchStatisticsResult;
  teams: readonly Team[];
  /** 내 팀 필터 값은 상위가 가진다. 이 영역은 읽고 바꾸기만 한다. */
  matchTeam: MatchTeamFilter;
  onMatchTeamChange: (matchTeam: MatchTeamFilter) => void;
  onSelectRecord: (recordId: string) => void;
}

/** 경기 성적: 내 팀 필터를 성적·상대 팀별·경기 목록에 함께 적용한다. */
export function MatchStatsSection({ result, teams, matchTeam, onMatchTeamChange, onSelectRecord }: MatchStatsSectionProps) {
  return (
    <section className="report-block report-block--wide" aria-labelledby="match-stats-title">
      <div className="block-head">
        <h3 className="block-title" id="match-stats-title">
          경기 성적
        </h3>
      </div>
      <MatchFilters teams={teams} matchTeam={matchTeam} onChange={onMatchTeamChange} />
      <MatchOverview counts={result.overview} personal={result.personal} />
      <div className="match-lists">
        <OpponentStats rows={result.opponents} />
        <MatchHistoryList rows={result.history} onSelect={onSelectRecord} />
      </div>
    </section>
  );
}

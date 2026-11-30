import { Icon } from '../../../components/ui/Icon';
import type { MatchTeamFilter } from '../../../domain/statisticsFilters';
import type { Team } from '../../../domain/types';
import type { LifetimeResult, StatisticsResult } from '../utils/aggregateStatistics';
import { LifetimeStats } from './LifetimeStats';
import { MatchStatsSection } from './MatchStatsSection';
import { MonthlyTimeChart } from './MonthlyTimeChart';
import { OverviewStats } from './OverviewStats';
import { SkillTimeStats } from './SkillTimeStats';
import { TeamTimeStats } from './TeamTimeStats';
import '../statistics.css';

interface StatisticsReportProps {
  result: StatisticsResult;
  /** 지금까지 전체 (모든 연도) */
  lifetime: LifetimeResult;
  /** 고를 수 있는 연도 (오름차순) */
  years: readonly number[];
  onYearChange: (year: number) => void;
  /** 월별 그래프에서 먼저 짚을 달 */
  focusMonth: number | null;
  matchTeamOptions: readonly Team[];
  matchTeam: MatchTeamFilter;
  onMatchTeamChange: (matchTeam: MatchTeamFilter) => void;
  onSelectRecord: (recordId: string) => void;
}

/**
 * 한 해의 하키 리포트. 위에서 아래로: 총 시간·훈련/경기 비중 → 월별 → 팀별 → 훈련 항목별 → 경기 성적.
 * 달력 아래에 이어 붙여, 스크롤만으로 모든 통계를 본다.
 */
export function StatisticsReport({ result, lifetime, years, onYearChange, focusMonth, matchTeamOptions, matchTeam, onMatchTeamChange, onSelectRecord }: StatisticsReportProps) {
  const { year } = result;
  const first = years[0] ?? year;
  const last = years[years.length - 1] ?? year;
  return (
    <section className="report" aria-labelledby="report-title" data-testid="calendar-statistics">
      <LifetimeStats lifetime={lifetime} />
      <div className="report-head">
        <h2 className="report-title" id="report-title" data-testid="stats-year">
          {year}년 통계
        </h2>
        <div className="report-year-nav">
          <button type="button" className="icon-btn" aria-label="이전 연도" disabled={year <= first} onClick={() => onYearChange(year - 1)}>
            <Icon name="chevron-left" size={20} />
          </button>
          <button type="button" className="icon-btn" aria-label="다음 연도" disabled={year >= last} onClick={() => onYearChange(year + 1)}>
            <Icon name="chevron-right" size={20} />
          </button>
        </div>
      </div>
      {result.overview.recordCount === 0 ? (
        <div className="report-empty-year" data-testid="overview-stats">
          <p className="report-empty-title">{year}년 기록이 아직 없어요</p>
          <p className="report-empty-desc">날짜를 눌러 기록하면 여기에 쌓여요.</p>
        </div>
      ) : (
        <div className="report-grid">
          <OverviewStats overview={result.overview} />
          <MonthlyTimeChart key={`${year}-${focusMonth ?? ''}`} rows={result.months} focusMonth={focusMonth} />
          <TeamTimeStats rows={result.teams} />
          <SkillTimeStats key={year} rows={result.skills} trainingCount={result.overview.trainingCount} />
          <MatchStatsSection result={result.match} teams={matchTeamOptions} matchTeam={matchTeam} onMatchTeamChange={onMatchTeamChange} onSelectRecord={onSelectRecord} />
        </div>
      )}
    </section>
  );
}

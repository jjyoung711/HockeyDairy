import { useCallback, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useToast } from '../components/ui/Toast';
import type { MatchTeamFilter } from '../domain/statisticsFilters';
import { isMatchRecord, type HockeyRecord, type TeamId } from '../domain/types';
import { CalendarGrid } from '../features/calendar/components/CalendarGrid';
import { CalendarHeader } from '../features/calendar/components/CalendarHeader';
import { CalendarModalController } from '../features/calendar/components/CalendarModalController';
import { InstallHint } from '../features/install/InstallHint';
import { MonthNavigation } from '../features/calendar/components/MonthNavigation';
import { MonthSummary } from '../features/calendar/components/MonthSummary';
import { TeamLegend } from '../features/calendar/components/TeamLegend';
import { useCalendarMonth } from '../features/calendar/hooks/useCalendarMonth';
import { useHorizontalSwipe } from '../features/calendar/hooks/useHorizontalSwipe';
import { buildCalendarChips } from '../features/calendar/utils/calendarChips';
import { buildMonthGrid } from '../features/calendar/utils/calendarDates';
import { GrowthCard } from '../features/growth/GrowthCard';
import { computeLifetime } from '../features/statistics/utils/aggregateStatistics';
import { StatisticsReport } from '../features/statistics/components/StatisticsReport';
import { useStatistics } from '../features/statistics/hooks/useStatistics';
import { computeOverview, computeResultCounts } from '../features/statistics/utils/aggregateStatistics';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { routeBuilders } from '../routing/routeBuilders';
import { describeRouteIssues, type RouteIssue } from '../routing/routeState';
import { useCalendarRoute } from '../routing/usePageRoute';
import { useRouteModal } from '../routing/useRouteModal';
import { selectRecordsByDateInMonth, selectTeamsById } from '../state/selectors';
import { useHockeyData } from '../state/useHockeyData';
import { useCalendarFeedSync } from '../features/import/useCalendarFeedSync';
import { parseMonthKey, todayDateKey, yearOfDateKey, type LocalDateKey } from '../utils/localDate';

/**
 * 메인 달력. 조회 중인 월·선택 날짜·열린 바텀시트는 URL(/calendar?month&panel&date&recordId)이 기준이다.
 * 달력 아래로 스크롤하면 보고 있는 달이 속한 해의 통계 전체가 이어진다.
 */
export function CalendarPage() {
  // 캘린더를 연결해 두었으면 새 하키 일정을 저절로 가져온다
  useCalendarFeedSync({ auto: true });
  const toast = useToast();
  const navigate = useNavigate();
  const onIssue = useCallback(
    (issues: RouteIssue[]) => {
      const message = describeRouteIssues(issues);
      if (message) toast.show(message);
    },
    [toast],
  );
  const { state: route, setMonth } = useCalendarRoute(onIssue);
  const { data } = useHockeyData();
  const calendar = useCalendarMonth({ month: route.month, onMonthChange: setMonth });
  const modal = useRouteModal('calendar');
  const wide = useMediaQuery('(min-width: 640px)');
  const today = todayDateKey();

  const weeks = useMemo(() => buildMonthGrid(route.month, today), [route.month, today]);
  const allByDate = useMemo(() => selectRecordsByDateInMonth(data, route.month), [data, route.month]);
  // 팀 정보에서 팀 이름을 누르면 달력·이달 요약에 그 팀 기록만
  const [teamFilter, setTeamFilter] = useState<TeamId | null>(null);
  const recordsByDate = useMemo(() => {
    if (teamFilter === null) return allByDate;
    const only = new Map<LocalDateKey, HockeyRecord[]>();
    for (const [date, records] of allByDate) {
      const kept = records.filter((record) => record.teamId === teamFilter);
      if (kept.length > 0) only.set(date, kept);
    }
    return only;
  }, [allByDate, teamFilter]);
  const teamsById = useMemo(() => selectTeamsById(data), [data]);
  const chipsByDate = useMemo(() => buildCalendarChips(recordsByDate, teamsById), [recordsByDate, teamsById]);
  const allMonthRecords = useMemo(() => [...allByDate.values()].flat(), [allByDate]);
  const monthRecords = useMemo(() => [...recordsByDate.values()].flat(), [recordsByDate]);
  const monthOverview = useMemo(() => computeOverview(monthRecords), [monthRecords]);
  const monthResults = useMemo(() => computeResultCounts(monthRecords.filter(isMatchRecord)), [monthRecords]);

  // 달력 아래 통계: 연도는 보고 있는 달을 따르고, 리포트에서 다른 해로 넘겨 볼 수 있다.
  // (달력의 해가 바뀌면 다시 그 해로 맞춘다)
  const monthParts = parseMonthKey(route.month);
  const calendarYear = monthParts?.year ?? yearOfDateKey(today);
  const [yearChoice, setYearChoice] = useState<{ base: number; year: number } | null>(null);
  const statsYear = yearChoice && yearChoice.base === calendarYear ? yearChoice.year : calendarYear;
  const [matchTeam, setMatchTeam] = useState<MatchTeamFilter>('all');
  const stats = useStatistics({ year: statsYear, matchTeam });
  const years = useMemo(() => {
    const list = new Set([...stats.years, calendarYear, statsYear]);
    return [...list].sort((a, b) => a - b);
  }, [stats.years, calendarYear, statsYear]);

  // 팀 정보: 달력 칸은 아이콘만, 이름은 '팀 정보'를 눌러 펼쳐 본다.
  // 활동 중인 팀 + 이 달에 기록이 있는 숨긴 팀
  const [teamsOpen, setTeamsOpen] = useState(false);
  const legendTeams = useMemo(() => {
    const shown = new Set(allMonthRecords.map((record) => record.teamId));
    return data.teams.filter((team) => team.active || shown.has(team.id) || team.id === teamFilter);
  }, [data.teams, allMonthRecords, teamFilter]);
  // 팀 정보를 닫으면 다시 모든 팀
  const toggleTeams = () => {
    if (teamsOpen) setTeamFilter(null);
    setTeamsOpen(!teamsOpen);
  };

  const gridRef = useRef<HTMLDivElement>(null);
  useHorizontalSwipe(gridRef, { onSwipeLeft: calendar.goNext, onSwipeRight: calendar.goPrev });

  const lifetime = useMemo(() => computeLifetime(data.records, todayDateKey()), [data.records]);

  return (
    <div className="page calendar-page" data-testid="calendar-page">
      <CalendarHeader
        userName={data.user.name}
        onOpenSettings={() => navigate(routeBuilders.settings())}
        teamsOpen={teamsOpen}
        onToggleTeams={toggleTeams}
      />
      {teamsOpen ? <TeamLegend teams={legendTeams} selected={teamFilter} onSelect={setTeamFilter} /> : null}
      <InstallHint />
      <MonthNavigation
        label={calendar.label}
        isCurrentMonth={calendar.isCurrentMonth}
        onPrev={calendar.goPrev}
        onNext={calendar.goNext}
        onCurrent={calendar.goCurrent}
      />
      <CalendarGrid
        ref={gridRef}
        weeks={weeks}
        chipsByDate={chipsByDate}
        maxVisible={wide ? 3 : 2}
        onSelectDate={(date) => modal.open(routeBuilders.calendarDay(route.month, date))}
      />
      <MonthSummary
        recordCount={monthOverview.recordCount}
        totalMinutes={monthOverview.totalMinutes}
        wins={monthResults.wins}
        losses={monthResults.losses}
        draws={monthResults.draws}
      />
      <div className="band" aria-hidden="true" />
      <StatisticsReport
        result={stats.result}
        lifetime={lifetime}
        years={years}
        onYearChange={(year) => setYearChoice({ base: calendarYear, year })}
        focusMonth={statsYear === calendarYear ? (monthParts?.month ?? null) : null}
        matchTeamOptions={stats.matchTeamOptions}
        matchTeam={matchTeam}
        onMatchTeamChange={setMatchTeam}
        onSelectRecord={(recordId) => modal.open(routeBuilders.calendarRecord(route.month, recordId))}
      />
      <div className="band" aria-hidden="true" />
      <GrowthCard records={data.records} />
      <CalendarModalController route={route} />
    </div>
  );
}

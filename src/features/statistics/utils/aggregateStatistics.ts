import { UNKNOWN_OPPONENT } from '../../../domain/recordKinds';
import { isMatchRecord, type HockeyRecord, type MatchRecord, type SkillId, type Team, type TeamId } from '../../../domain/types';
import { getMatchResultOrNull, type MatchResult } from '../../../domain/matchResult';
import type { TeamIconId } from '../../../domain/teamIcons';
import type { MatchTeamFilter } from '../../../domain/statisticsFilters';
import { TRAINING_SKILLS, UNCLASSIFIED_LABEL } from '../../../domain/trainingSkills';
import { getTrainingAllocation } from '../../../domain/trainingTime';
import { MAX_SUPPORTED_YEAR, MIN_SUPPORTED_YEAR, yearOfDateKey, type LocalDateKey } from '../../../utils/localDate';
import { nameKey } from '../../../utils/text';

/**
 * 순수 통계 계산. 화면 컴포넌트는 여기서 만든 결과를 표시만 한다.
 * - 전체 시간은 각 기록의 총 운동 시간만 더한다. (기술별 시간을 다시 더하지 않음)
 * - 기술별 시간은 훈련 기록에서 실제로 배분한 시간만 더한다.
 * - 운동한 날은 날짜 기준으로 한 번만 센다.
 */

export interface ResultCounts {
  games: number;
  /** 점수를 적은 경기 수 (승·무·패와 비율의 기준) */
  scored: number;
  wins: number;
  losses: number;
  draws: number;
  /** 소수점 첫째 자리 퍼센트. 경기가 없으면 null (0으로 나누지 않음) */
  winRate: number | null;
  lossRate: number | null;
  drawRate: number | null;
}

export interface OverviewResult {
  totalMinutes: number;
  trainingMinutes: number;
  gameMinutes: number;
  activeDays: number;
  recordCount: number;
  /** 훈련 기록 수 (항목별 '횟수' 비율의 기준) */
  trainingCount: number;
}

export interface TeamTimeRow {
  teamId: TeamId;
  name: string;
  color: string;
  icon: TeamIconId;
  active: boolean;
  totalMinutes: number;
  trainingMinutes: number;
  gameMinutes: number;
  trainingCount: number;
  gameCount: number;
  recordCount: number;
}

export interface MonthTimeRow {
  /** 1~12 */
  month: number;
  totalMinutes: number;
  trainingMinutes: number;
  gameMinutes: number;
  trainingCount: number;
  gameCount: number;
}

export interface SkillTimeRow {
  id: SkillId | 'unclassified';
  label: string;
  minutes: number;
  /** 이 항목을 체크한 훈련 수 (시간을 적지 않고 체크만 한 훈련도 센다) */
  sessions: number;
}

export interface OpponentRow extends ResultCounts {
  key: string;
  name: string;
}

export interface MatchHistoryRow {
  recordId: string;
  date: LocalDateKey;
  teamId: TeamId;
  teamName: string;
  teamColor: string;
  teamIcon: TeamIconId;
  opponentName: string;
  myScore: number | null;
  opponentScore: number | null;
  /** 점수가 없으면 null */
  result: MatchResult | null;
  minutes: number;
  createdAt: string;
  myGoals: number;
  myPenalties: number;
}

/** 나의 기록: 경기에서 내가 넣은 골·받은 페널티 */
export interface PersonalTotals {
  goals: number;
  penalties: number;
  /** 골을 넣은 경기 수 */
  scoringGames: number;
}

export function computePersonal(games: readonly { myGoals?: number; myPenalties?: number }[]): PersonalTotals {
  let goals = 0;
  let penalties = 0;
  let scoringGames = 0;
  for (const game of games) {
    goals += game.myGoals ?? 0;
    penalties += game.myPenalties ?? 0;
    if ((game.myGoals ?? 0) > 0) scoringGames += 1;
  }
  return { goals, penalties, scoringGames };
}

export interface MatchStatisticsResult {
  overview: ResultCounts;
  personal: PersonalTotals;
  opponents: OpponentRow[];
  history: MatchHistoryRow[];
}

export interface StatisticsResult {
  year: number;
  overview: OverviewResult;
  months: MonthTimeRow[];
  teams: TeamTimeRow[];
  skills: SkillTimeRow[];
  match: MatchStatisticsResult;
}

export interface StatisticsInput {
  records: readonly HockeyRecord[];
  teams: readonly Team[];
  year: number;
  matchTeam: MatchTeamFilter;
}

/** part ÷ whole × 100 을 소수점 첫째 자리로. whole이 0이면 null */
export function percentOf(part: number, whole: number): number | null {
  if (whole <= 0) return null;
  return Math.round((part * 1000) / whole) / 10;
}

export function formatPercent(value: number | null): string {
  return value === null ? '–' : `${value.toFixed(1)}%`;
}

export function filterByYear(records: readonly HockeyRecord[], year: number): HockeyRecord[] {
  return records.filter((record) => yearOfDateKey(record.date) === year);
}

export function computeOverview(records: readonly HockeyRecord[]): OverviewResult {
  let totalMinutes = 0;
  let trainingMinutes = 0;
  let gameMinutes = 0;
  let trainingCount = 0;
  const days = new Set<LocalDateKey>();
  for (const record of records) {
    totalMinutes += record.totalMinutes;
    if (record.kind === 'training') {
      trainingMinutes += record.totalMinutes;
      trainingCount += 1;
    } else gameMinutes += record.totalMinutes;
    days.add(record.date);
  }
  return { totalMinutes, trainingMinutes, gameMinutes, activeDays: days.size, recordCount: records.length, trainingCount };
}

/** 활동 중인 팀은 기록이 없어도 보여주고, 숨긴 팀은 그 해 기록이 있을 때만 보여준다. */
export function computeTeamTimes(records: readonly HockeyRecord[], teams: readonly Team[]): TeamTimeRow[] {
  const rows = new Map<TeamId, TeamTimeRow>();
  teams.forEach((team) => {
    rows.set(team.id, { teamId: team.id, name: team.name, color: team.color, icon: team.icon, active: team.active, totalMinutes: 0, trainingMinutes: 0, gameMinutes: 0, trainingCount: 0, gameCount: 0, recordCount: 0 });
  });
  for (const record of records) {
    const row = rows.get(record.teamId);
    if (!row) continue;
    row.totalMinutes += record.totalMinutes;
    row.recordCount += 1;
    if (record.kind === 'training') {
      row.trainingMinutes += record.totalMinutes;
      row.trainingCount += 1;
    } else {
      row.gameMinutes += record.totalMinutes;
      row.gameCount += 1;
    }
  }
  const order = new Map(teams.map((team, index) => [team.id, index]));
  return [...rows.values()]
    .filter((row) => row.active || row.recordCount > 0)
    .sort((a, b) => b.totalMinutes - a.totalMinutes || (order.get(a.teamId) ?? 0) - (order.get(b.teamId) ?? 0));
}

export function computeSkillTimes(records: readonly HockeyRecord[]): SkillTimeRow[] {
  const totals = new Map<SkillId, number>(TRAINING_SKILLS.map((skill) => [skill.id, 0]));
  const sessions = new Map<SkillId, number>(TRAINING_SKILLS.map((skill) => [skill.id, 0]));
  let unclassified = 0;
  let unclassifiedSessions = 0;
  for (const record of records) {
    if (record.kind !== 'training') continue;
    for (const skill of TRAINING_SKILLS) {
      const minutes = record.skillMinutes[skill.id];
      if (typeof minutes === 'number') {
        totals.set(skill.id, (totals.get(skill.id) ?? 0) + minutes);
        sessions.set(skill.id, (sessions.get(skill.id) ?? 0) + 1);
      }
    }
    const left = getTrainingAllocation(record.totalMinutes, record.skillMinutes).unclassifiedMinutes;
    unclassified += left;
    if (left > 0) unclassifiedSessions += 1;
  }
  return [
    ...TRAINING_SKILLS.map((skill) => ({ id: skill.id, label: skill.label, minutes: totals.get(skill.id) ?? 0, sessions: sessions.get(skill.id) ?? 0 })),
    { id: 'unclassified' as const, label: UNCLASSIFIED_LABEL, minutes: unclassified, sessions: unclassifiedSessions },
  ];
}

/** 1~12월 각각의 시간 (기록이 없는 달도 0으로 채운다) */
export function computeMonthTimes(records: readonly HockeyRecord[]): MonthTimeRow[] {
  const rows: MonthTimeRow[] = Array.from({ length: 12 }, (_, index) => ({ month: index + 1, totalMinutes: 0, trainingMinutes: 0, gameMinutes: 0, trainingCount: 0, gameCount: 0 }));
  for (const record of records) {
    const row = rows[Number(record.date.slice(5, 7)) - 1];
    if (!row) continue;
    row.totalMinutes += record.totalMinutes;
    if (record.kind === 'training') {
      row.trainingMinutes += record.totalMinutes;
      row.trainingCount += 1;
    } else {
      row.gameMinutes += record.totalMinutes;
      row.gameCount += 1;
    }
  }
  return rows;
}

export interface LifetimeResult {
  firstDate: LocalDateKey | null;
  /** 첫 기록부터 오늘까지 (달력 기준) */
  years: number;
  months: number;
  totalMinutes: number;
  recordCount: number;
  trainingCount: number;
  gameCount: number;
  trainingMinutes: number;
  gameMinutes: number;
  activeDays: number;
  /** 지금까지 내가 넣은 골·받은 페널티 */
  goals: number;
  penalties: number;
}

/** 지금까지 전체: 첫 기록부터 몇 년 몇 개월, 총 몇 회·몇 시간 (모든 연도·팀) */
export function computeLifetime(records: readonly HockeyRecord[], today: LocalDateKey): LifetimeResult {
  let firstDate: LocalDateKey | null = null;
  let trainingCount = 0;
  let trainingMinutes = 0;
  let gameMinutes = 0;
  const days = new Set<LocalDateKey>();
  for (const record of records) {
    if (firstDate === null || record.date < firstDate) firstDate = record.date;
    days.add(record.date);
    if (record.kind === 'training') {
      trainingCount += 1;
      trainingMinutes += record.totalMinutes;
    } else gameMinutes += record.totalMinutes;
  }
  let years = 0;
  let months = 0;
  if (firstDate) {
    const [fy, fm, fd] = firstDate.split('-').map(Number) as [number, number, number];
    const [ty, tm, td] = today.split('-').map(Number) as [number, number, number];
    let total = (ty - fy) * 12 + (tm - fm) - (td < fd ? 1 : 0);
    if (total < 0) total = 0;
    years = Math.floor(total / 12);
    months = total % 12;
  }
  return {
    firstDate,
    years,
    months,
    totalMinutes: trainingMinutes + gameMinutes,
    recordCount: records.length,
    trainingCount,
    gameCount: records.length - trainingCount,
    trainingMinutes,
    gameMinutes,
    activeDays: days.size,
    ...(() => {
      const totals = computePersonal(records.filter(isMatchRecord));
      return { goals: totals.goals, penalties: totals.penalties };
    })(),
  };
}

export function filterGames(records: readonly HockeyRecord[], filters: { matchTeam: MatchTeamFilter }): MatchRecord[] {
  return records.filter(
    (record): record is MatchRecord => isMatchRecord(record) && (filters.matchTeam === 'all' || record.teamId === filters.matchTeam),
  );
}

/** 경기 수는 모든 경기, 승·무·패와 비율은 점수를 적은 경기만 */
export function computeResultCounts(games: readonly { myScore: number | null; opponentScore: number | null }[]): ResultCounts {
  let wins = 0;
  let losses = 0;
  let draws = 0;
  for (const game of games) {
    const result = getMatchResultOrNull(game.myScore, game.opponentScore);
    if (result === 'win') wins += 1;
    else if (result === 'loss') losses += 1;
    else if (result === 'draw') draws += 1;
  }
  const total = wins + losses + draws;
  return {
    games: games.length,
    scored: total,
    wins,
    losses,
    draws,
    winRate: percentOf(wins, total),
    lossRate: percentOf(losses, total),
    drawRate: percentOf(draws, total),
  };
}

function byNewest(a: { date: string; createdAt: string }, b: { date: string; createdAt: string }): number {
  return b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);
}

/** 상대 팀별 성적 (이름은 공백·대소문자 차이를 같은 팀으로 본다) */
export function computeOpponentStats(games: readonly MatchRecord[]): OpponentRow[] {
  const groups = new Map<string, { name: string; games: MatchRecord[] }>();
  // 상대를 모르는 경기는 상대 팀별 성적에서 뺀다
  for (const game of [...games].sort(byNewest)) {
    if (game.opponentName === UNKNOWN_OPPONENT) continue;
    const key = nameKey(game.opponentName);
    const group = groups.get(key);
    if (group) group.games.push(game);
    else groups.set(key, { name: game.opponentName, games: [game] });
  }
  return [...groups.entries()]
    .map(([key, group]) => ({ key, name: group.name, ...computeResultCounts(group.games) }))
    .sort((a, b) => b.games - a.games || a.name.localeCompare(b.name, 'ko'));
}

export function buildMatchHistory(games: readonly MatchRecord[], teamsById: ReadonlyMap<TeamId, Team>): MatchHistoryRow[] {
  return [...games].sort(byNewest).map((game) => {
    const team = teamsById.get(game.teamId);
    return {
      recordId: game.id,
      date: game.date,
      teamId: game.teamId,
      teamName: team?.name ?? '알 수 없는 팀',
      teamColor: team?.color ?? '#a2aab8',
      teamIcon: team?.icon ?? 'circle',
      opponentName: game.opponentName,
      myScore: game.myScore,
      opponentScore: game.opponentScore,
      result: getMatchResultOrNull(game.myScore, game.opponentScore),
      minutes: game.totalMinutes,
      createdAt: game.createdAt,
      myGoals: game.myGoals ?? 0,
      myPenalties: game.myPenalties ?? 0,
    };
  });
}

/** 통계 연도 선택 범위: 기록이 있는 해 ~ 올해 */
export function availableYears(records: readonly HockeyRecord[], currentYear: number): number[] {
  let min = currentYear;
  let max = currentYear;
  for (const record of records) {
    const year = yearOfDateKey(record.date);
    if (year < min) min = year;
    if (year > max) max = year;
  }
  min = Math.max(MIN_SUPPORTED_YEAR, min);
  max = Math.min(MAX_SUPPORTED_YEAR, max);
  const years: number[] = [];
  for (let year = min; year <= max; year += 1) years.push(year);
  return years;
}

export function aggregateStatistics({ records, teams, year, matchTeam }: StatisticsInput): StatisticsResult {
  const yearRecords = filterByYear(records, year);
  const games = filterGames(yearRecords, { matchTeam });
  const teamsById = new Map(teams.map((team) => [team.id, team]));
  const history = buildMatchHistory(games, teamsById);
  return {
    year,
    overview: computeOverview(yearRecords),
    months: computeMonthTimes(yearRecords),
    teams: computeTeamTimes(yearRecords, teams),
    skills: computeSkillTimes(yearRecords),
    match: {
      overview: computeResultCounts(games),
      personal: computePersonal(games),
      opponents: computeOpponentStats(games),
      history,
    },
  };
}

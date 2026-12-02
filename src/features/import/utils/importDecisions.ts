import { MATCH_DEFAULT_MINUTES, UNKNOWN_OPPONENT } from '../../../domain/recordKinds';
import { guessTeamInput, UNDECIDED_TEAM_NAME, isUndecidedTeamName } from '../../../domain/teamGuess';
import type { HockeyRecord, RecordId, RecordInput, Team } from '../../../domain/types';
import { nameKey } from '../../../utils/text';
import { NEW_TEAM_PREFIX, type ImportParseResult, type ImportRow } from './parseRecordText';

/**
 * 복원 전에 줄마다 사람이 고른 것: 훈련으로 넣기 / 경기로 넣기 / 빼기.
 * 앱이 하키라고 본 줄은 읽은 대로(훈련·경기) 골라 두고, 애매한 줄·하키가 아닌 줄·이미 있는 줄은 '빼기'로 둔다.
 */
export type ImportChoice = 'training' | 'match' | 'delete';

const TRAINING_MINUTES = 90;

/** 줄을 알아보는 열쇠 (줄 번호 + 글: 글을 고치면 고른 것이 따라가지 않도록) */
export function rowKey(row: ImportRow): string {
  return `${row.line}:${row.text}`;
}

/** 이 줄을 훈련·경기로 넣을 수 있는지 (날짜를 못 읽은 줄은 못 넣는다) */
export function isChoosable(row: ImportRow): boolean {
  if (row.status === 'error') return row.review !== undefined;
  if (row.status === 'skipped') return row.input !== undefined;
  return true;
}

/** 앱이 처음 골라 두는 것 */
export function defaultChoice(row: ImportRow): ImportChoice | null {
  if (!isChoosable(row)) return null;
  if (row.status === 'ready' && !row.doubtful) return row.input.kind;
  return 'delete';
}

export function choiceOf(row: ImportRow, chosen: ReadonlyMap<string, ImportChoice>): ImportChoice | null {
  return chosen.get(rowKey(row)) ?? defaultChoice(row);
}

/** 훈련 ↔ 경기로 바꾼 기록 (시간은 기본값이면 그 종류의 기본값으로: 훈련은 팀 기본 시간, 경기 1시간) */
export function convertInput(input: RecordInput, kind: 'training' | 'match', trainingMinutes = TRAINING_MINUTES): RecordInput {
  if (input.kind === kind) return input;
  const base = { date: input.date, teamId: input.teamId };
  if (kind === 'match') {
    return {
      ...base,
      kind: 'match',
      totalMinutes: input.totalMinutes === TRAINING_MINUTES || input.totalMinutes === trainingMinutes ? MATCH_DEFAULT_MINUTES : input.totalMinutes,
      memo: input.memo,
      opponentName: UNKNOWN_OPPONENT,
      myScore: null,
      opponentScore: null,
    };
  }
  const extra = input.kind === 'match' ? [input.opponentName !== UNKNOWN_OPPONENT ? input.opponentName : '', input.myScore !== null ? `${input.myScore}:${input.opponentScore}` : ''] : [];
  return {
    ...base,
    kind: 'training',
    totalMinutes: input.totalMinutes === MATCH_DEFAULT_MINUTES ? trainingMinutes : input.totalMinutes,
    memo: [input.memo, ...extra].filter(Boolean).join(' '),
    skillMinutes: {},
  };
}

export interface DecidedImport {
  inputs: RecordInput[];
  /** 그날 이미 있는 경기에 점수·상대를 넣을 것 (기록 id → 고친 뒤 모습) */
  updates: { recordId: RecordId; input: RecordInput; before: HockeyRecord }[];
  /** 같이 만들 새 팀 (임시 id) */
  newTeams: Team[];
  /** 넣을 줄 (rows 순서) */
  rows: ImportRow[];
}

/**
 * 고른 대로 넣을 기록을 만든다.
 * 팀을 모르는 줄(하키가 아니라고 본 줄 등)을 훈련·경기로 고르면 '팀 이름 없는 일정' 팀(기본 팀 미정)으로 넣는다.
 */
export function decideImport(result: ImportParseResult, chosen: ReadonlyMap<string, ImportChoice>, allTeams: readonly Team[], fallback: Team | 'undecided'): DecidedImport {
  const inputs: RecordInput[] = [];
  const rows: ImportRow[] = [];
  const usedTeamIds = new Set<string>();
  let undecided: Team | null = null;
  const fallbackTeam = (): Team => {
    if (fallback !== 'undecided') return fallback;
    if (undecided) return undecided;
    const existing = allTeams.find((team) => isUndecidedTeamName(team.name)) ?? result.newTeams.find((team) => isUndecidedTeamName(team.name));
    undecided = existing ?? { id: `${NEW_TEAM_PREFIX}${nameKey(UNDECIDED_TEAM_NAME)}`, ...guessTeamInput(UNDECIDED_TEAM_NAME, allTeams, TRAINING_MINUTES), active: true, createdAt: '' };
    return undecided;
  };

  const updates: DecidedImport['updates'] = [];
  for (const row of result.rows) {
    const choice = choiceOf(row, chosen);
    if (choice === null || choice === 'delete') continue;
    // 그날 경기에 점수 넣기: 훈련·경기 어느 쪽을 골라도 그 경기를 고친다
    if (row.status === 'ready' && row.update) {
      updates.push({ recordId: row.update.recordId, input: row.input, before: row.update.before });
      rows.push(row);
      continue;
    }
    let base: RecordInput | null = null;
    if (row.status === 'ready' || (row.status === 'skipped' && row.input)) base = row.input ?? null;
    else if (row.status === 'error' && row.review) {
      const team = fallbackTeam();
      base = { kind: 'training', date: row.review.date, teamId: team.id, totalMinutes: team.defaultMinutes, memo: row.review.title, skillMinutes: {} };
    }
    if (!base) continue;
    const baseTeamId = base.teamId;
    const team = allTeams.find((candidate) => candidate.id === baseTeamId) ?? result.newTeams.find((candidate) => candidate.id === baseTeamId) ?? ((undecided as Team | null)?.id === baseTeamId ? (undecided as Team | null) ?? undefined : undefined);
    const input = convertInput(base, choice, team?.defaultMinutes ?? TRAINING_MINUTES);
    inputs.push(input);
    rows.push(row);
    usedTeamIds.add(input.teamId);
  }

  const candidates = [...result.newTeams, ...(undecided ? [undecided] : [])];
  const newTeams = candidates.filter((team, index) => team.id.startsWith(NEW_TEAM_PREFIX) && usedTeamIds.has(team.id) && candidates.findIndex((other) => other.id === team.id) === index);
  return { inputs, updates, newTeams, rows };
}

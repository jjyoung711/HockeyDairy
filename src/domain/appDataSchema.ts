import {
  APP_SCHEMA_VERSION,
  type AppData,
  type HockeyRecord,
  type SkillMinutes,
  type Team,
} from './types';
import { isSkillId, LEGACY_SKILL_IDS } from './trainingSkills';
import { isRecordKind } from './recordKinds';
import { isTeamColor } from './teamColors';
import { isTeamIcon, nextTeamIcon, type TeamIconId } from './teamIcons';
import { findTeamPreset } from './teamPresets';
import { sumSkillMinutes } from './trainingTime';
import { isDateKey } from '../utils/localDate';
import { isEntityId } from '../utils/id';
import { nameKey, normalizeMemo, normalizeName } from '../utils/text';

/**
 * 앱 데이터 런타임 검증.
 * 브라우저 저장소에서 읽은 값과 백업 파일 모두 이 함수를 통과해야 앱 데이터가 된다.
 * 통과한 값은 알려진 필드만으로 다시 만들어지므로 승패·미분류 같은 계산값이나
 * 다른 종류의 필드가 섞여 들어오지 않는다.
 */

export const DATA_LIMITS = {
  userName: 20,
  teamName: 20,
  opponentName: 30,
  /** 예전 버전의 대회 기록을 경기로 옮길 때 읽는 대회명 길이 */
  legacyTournamentName: 40,
  memo: 500,
  maxMinutes: 23 * 60 + 59,
  maxScore: 99,
  maxTeams: 50,
  maxRecords: 20000,
  /** 한 경기에 내 골·페널티 수 */
  maxPersonal: 99,
} as const;

export type ParseResult<T> = { ok: true; value: T } | { ok: false; errors: string[] };

type UnknownObject = Record<string, unknown>;

const MAX_ERRORS = 12;
const GAME_ONLY_FIELDS = ['opponentName', 'myScore', 'opponentScore', 'tournamentName', 'myGoals', 'myPenalties'] as const;
/** 예전 버전은 경기와 대회를 나눠 저장했다. 대회 기록은 읽을 때 경기로 합친다. */
const LEGACY_TOURNAMENT_KIND = 'tournament';

/** 내 골·페널티: 1 이상일 때만 남긴다 (0은 적지 않은 것과 같다) */
export function personalFields(goals: number | null | undefined, penalties: number | null | undefined): { myGoals?: number; myPenalties?: number } {
  return { ...(goals ? { myGoals: goals } : {}), ...(penalties ? { myPenalties: penalties } : {}) };
}

function isObject(value: unknown): value is UnknownObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIntegerInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 40 && !Number.isNaN(Date.parse(value));
}

function readName(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const normalized = normalizeName(value);
  if (normalized.length === 0 || normalized.length > maxLength) return null;
  return normalized;
}

class ErrorCollector {
  readonly list: string[] = [];
  add(message: string): void {
    if (this.list.length < MAX_ERRORS) this.list.push(message);
  }
  get count(): number {
    return this.list.length;
  }
}

/** 아이콘이 생기기 전에 저장된 팀은 icon 없이 읽고, 팀 목록을 다 읽은 뒤 채운다. */
type ParsedTeam = Omit<Team, 'icon'> & { icon: TeamIconId | null };

function parseTeam(raw: unknown, label: string, errors: ErrorCollector): ParsedTeam | null {
  if (!isObject(raw)) {
    errors.add(`${label}: 형식이 올바르지 않아요.`);
    return null;
  }
  const before = errors.count;
  if (!isEntityId(raw.id)) errors.add(`${label}: ID가 올바르지 않아요.`);
  const name = readName(raw.name, DATA_LIMITS.teamName);
  if (name === null) errors.add(`${label}: 팀 이름이 비어 있거나 너무 길어요.`);
  if (!isTeamColor(raw.color)) errors.add(`${label}: 색상 값이 올바르지 않아요.`);
  if ('icon' in raw && !isTeamIcon(raw.icon)) errors.add(`${label}: 아이콘 값이 올바르지 않아요.`);
  if (!isIntegerInRange(raw.defaultMinutes, 1, DATA_LIMITS.maxMinutes)) errors.add(`${label}: 기본 운동 시간이 올바르지 않아요.`);
  if (typeof raw.active !== 'boolean') errors.add(`${label}: 활동 여부 값이 없어요.`);
  if (!isTimestamp(raw.createdAt)) errors.add(`${label}: 생성 시각이 올바르지 않아요.`);
  if (errors.count !== before) return null;
  return {
    id: raw.id as string,
    name: name as string,
    color: (raw.color as string).toLowerCase(),
    icon: isTeamIcon(raw.icon) ? raw.icon : null,
    defaultMinutes: raw.defaultMinutes as number,
    active: raw.active as boolean,
    createdAt: raw.createdAt as string,
  };
}

function parseSkillMinutes(raw: unknown, label: string, errors: ErrorCollector): SkillMinutes | null {
  if (!isObject(raw)) {
    errors.add(`${label}: 기술별 시간 형식이 올바르지 않아요.`);
    return null;
  }
  const result: SkillMinutes = {};
  for (const [rawKey, value] of Object.entries(raw)) {
    // 예전 버전 항목(아웃사이드 턴 등)은 지금 항목으로 옮기고, 같은 항목으로 모이면 더한다.
    const key = isSkillId(rawKey) ? rawKey : LEGACY_SKILL_IDS[rawKey];
    if (!key) {
      errors.add(`${label}: 알 수 없는 기술(${rawKey.slice(0, 20)})이 있어요.`);
      return null;
    }
    if (!isIntegerInRange(value, 0, DATA_LIMITS.maxMinutes)) {
      errors.add(`${label}: 기술별 시간은 0 이상의 정수 분이어야 해요.`);
      return null;
    }
    result[key] = (result[key] ?? 0) + value;
  }
  return result;
}

function parseRecord(raw: unknown, label: string, teamIds: ReadonlySet<string>, errors: ErrorCollector): HockeyRecord | null {
  if (!isObject(raw)) {
    errors.add(`${label}: 형식이 올바르지 않아요.`);
    return null;
  }
  const before = errors.count;
  const isLegacyTournament = raw.kind === LEGACY_TOURNAMENT_KIND;
  if (!isEntityId(raw.id)) errors.add(`${label}: ID가 올바르지 않아요.`);
  if (!isRecordKind(raw.kind) && !isLegacyTournament) errors.add(`${label}: 기록 종류가 올바르지 않아요.`);
  if (!isDateKey(raw.date)) errors.add(`${label}: 날짜가 올바르지 않아요.`);
  if (typeof raw.teamId !== 'string' || !teamIds.has(raw.teamId)) errors.add(`${label}: 연결된 팀을 찾을 수 없어요.`);
  if (!isIntegerInRange(raw.totalMinutes, 1, DATA_LIMITS.maxMinutes)) errors.add(`${label}: 총 운동 시간이 올바르지 않아요.`);
  if (typeof raw.memo !== 'string' || raw.memo.length > DATA_LIMITS.memo * 2) errors.add(`${label}: 메모 형식이 올바르지 않아요.`);
  if (!isTimestamp(raw.createdAt) || !isTimestamp(raw.updatedAt)) errors.add(`${label}: 저장 시각이 올바르지 않아요.`);
  if (errors.count !== before) return null;

  const common = {
    id: raw.id as string,
    date: raw.date as string,
    teamId: raw.teamId as string,
    totalMinutes: raw.totalMinutes as number,
    memo: normalizeMemo(raw.memo as string).slice(0, DATA_LIMITS.memo),
    createdAt: raw.createdAt as string,
    updatedAt: raw.updatedAt as string,
  };

  if (raw.kind === 'training') {
    if (GAME_ONLY_FIELDS.some((field) => field in raw)) {
      errors.add(`${label}: 훈련 기록에 경기 항목이 섞여 있어요.`);
      return null;
    }
    const skillMinutes = parseSkillMinutes(raw.skillMinutes, label, errors);
    if (!skillMinutes) return null;
    if (sumSkillMinutes(skillMinutes) > common.totalMinutes) {
      errors.add(`${label}: 기술별 시간 합계가 총 운동 시간보다 많아요.`);
      return null;
    }
    return { id: common.id, kind: 'training', date: common.date, teamId: common.teamId, totalMinutes: common.totalMinutes, skillMinutes, memo: common.memo, createdAt: common.createdAt, updatedAt: common.updatedAt };
  }

  if ('skillMinutes' in raw) {
    errors.add(`${label}: 경기 기록에 훈련 항목이 섞여 있어요.`);
    return null;
  }
  const opponentName = readName(raw.opponentName, DATA_LIMITS.opponentName);
  if (opponentName === null) errors.add(`${label}: 상대 팀 이름이 올바르지 않아요.`);
  // 점수는 선택: 둘 다 없거나(null·빠짐) 둘 다 0 이상의 정수
  const noScore = (raw.myScore === null || raw.myScore === undefined) && (raw.opponentScore === null || raw.opponentScore === undefined);
  if (!noScore && (!isIntegerInRange(raw.myScore, 0, DATA_LIMITS.maxScore) || !isIntegerInRange(raw.opponentScore, 0, DATA_LIMITS.maxScore))) {
    errors.add(`${label}: 점수는 0 이상의 정수여야 해요.`);
  }
  if (!isLegacyTournament && 'tournamentName' in raw) errors.add(`${label}: 경기 기록에 알 수 없는 항목이 있어요.`);
  // 내 골·페널티는 선택: 없거나 0~99 정수
  const personal = (value: unknown) => value === undefined || value === null || isIntegerInRange(value, 0, DATA_LIMITS.maxPersonal);
  if (!personal(raw.myGoals) || !personal(raw.myPenalties)) errors.add(`${label}: 골·페널티 수는 0 이상의 정수여야 해요.`);
  if (errors.count !== before) return null;

  // 예전 대회 기록: 경기로 바꾸고, 대회명은 잃지 않도록 메모 앞에 붙인다.
  const legacyName = isLegacyTournament ? readName(raw.tournamentName, DATA_LIMITS.legacyTournamentName) : null;
  const memo = legacyName ? [legacyName, common.memo].filter(Boolean).join('\n').slice(0, DATA_LIMITS.memo) : common.memo;
  return {
    id: common.id,
    kind: 'match',
    date: common.date,
    teamId: common.teamId,
    totalMinutes: common.totalMinutes,
    opponentName: opponentName as string,
    myScore: noScore ? null : (raw.myScore as number),
    opponentScore: noScore ? null : (raw.opponentScore as number),
    ...personalFields(raw.myGoals as number | null | undefined, raw.myPenalties as number | null | undefined),
    memo,
    createdAt: common.createdAt,
    updatedAt: common.updatedAt,
  };
}

/**
 * 아이콘이 없던 예전 팀: 기본 선택지 이름(블랙핑크 등)이면 그 팀의 아이콘·색으로,
 * 아니면 아직 쓰지 않은 모양을 순서대로 채운다. 이미 아이콘이 있는 팀은 그대로 둔다.
 */
function fillMissingTeamIcons(teams: readonly ParsedTeam[]): Team[] {
  const used = teams.flatMap((team) => (team.icon ? [team.icon] : []));
  return teams.map((team) => {
    if (team.icon) return { ...team, icon: team.icon };
    const preset = findTeamPreset(team.name);
    const icon = preset?.icon ?? nextTeamIcon(used);
    used.push(icon);
    return { ...team, icon, color: preset ? preset.color : team.color };
  });
}

export function parseAppData(raw: unknown): ParseResult<AppData> {
  const errors = new ErrorCollector();
  if (!isObject(raw)) return { ok: false, errors: ['데이터 형식이 올바르지 않아요.'] };
  if (raw.schemaVersion !== APP_SCHEMA_VERSION) return { ok: false, errors: ['지원하지 않는 데이터 버전이에요.'] };
  if (typeof raw.onboarded !== 'boolean') errors.add('최초 등록 상태 값이 없어요.');

  let userName = '';
  if (!isObject(raw.user) || typeof raw.user.name !== 'string') {
    errors.add('사용자 정보가 없어요.');
  } else {
    userName = normalizeName(raw.user.name);
    if (userName.length > DATA_LIMITS.userName) errors.add('이름이 너무 길어요.');
  }

  const parsedTeams: ParsedTeam[] = [];
  if (!Array.isArray(raw.teams) || raw.teams.length > DATA_LIMITS.maxTeams) {
    errors.add('팀 목록 형식이 올바르지 않아요.');
  } else {
    const ids = new Set<string>();
    const names = new Set<string>();
    raw.teams.forEach((item, index) => {
      const team = parseTeam(item, `팀 ${index + 1}`, errors);
      if (!team) return;
      if (ids.has(team.id)) errors.add(`팀 ${index + 1}: 같은 ID가 중복돼요.`);
      if (names.has(nameKey(team.name))) errors.add(`팀 ${index + 1}: 같은 이름의 팀이 중복돼요.`);
      ids.add(team.id);
      names.add(nameKey(team.name));
      parsedTeams.push(team);
    });
  }
  const teams = fillMissingTeamIcons(parsedTeams);

  const records: HockeyRecord[] = [];
  if (!Array.isArray(raw.records) || raw.records.length > DATA_LIMITS.maxRecords) {
    errors.add('기록 목록 형식이 올바르지 않아요.');
  } else {
    const teamIds = new Set(teams.map((team) => team.id));
    const recordIds = new Set<string>();
    raw.records.forEach((item, index) => {
      const record = parseRecord(item, `기록 ${index + 1}`, teamIds, errors);
      if (!record) return;
      if (recordIds.has(record.id)) {
        errors.add(`기록 ${index + 1}: 같은 ID가 중복돼요.`);
        return;
      }
      recordIds.add(record.id);
      records.push(record);
    });
  }

  if (raw.onboarded === true) {
    if (!userName) errors.add('등록 완료 데이터에 이름이 없어요.');
    if (!teams.some((team) => team.active)) errors.add('등록 완료 데이터에 활동 중인 팀이 없어요.');
  }

  if (errors.count > 0) return { ok: false, errors: errors.list };
  return {
    ok: true,
    value: {
      schemaVersion: APP_SCHEMA_VERSION,
      onboarded: raw.onboarded as boolean,
      user: { name: userName },
      teams,
      records,
    },
  };
}

/** 저장 직전 기록 한 건을 같은 규칙으로 검사한다. */
export function validateRecordShape(record: HockeyRecord, teamIds: ReadonlySet<string>): ParseResult<HockeyRecord> {
  const errors = new ErrorCollector();
  const parsed = parseRecord(record, '기록', teamIds, errors);
  if (!parsed) return { ok: false, errors: errors.list };
  return { ok: true, value: parsed };
}

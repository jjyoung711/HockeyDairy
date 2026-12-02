import type { AppData, HockeyRecord, RecordId, RecordInput, Team, TeamId, TeamInput } from '../domain/types';
import { buildRecord } from '../domain/recordFactory';
import { DATA_LIMITS, validateRecordShape } from '../domain/appDataSchema';
import { isTeamColor } from '../domain/teamColors';
import { isTeamIcon } from '../domain/teamIcons';
import { nameKey, normalizeName } from '../utils/text';

/**
 * 순수 데이터 변경 함수. 현재 데이터를 받아 새 데이터를 돌려준다.
 * Provider는 이 결과를 먼저 저장소에 저장하고, 성공했을 때만 화면 상태로 반영한다.
 */

export type MutationOutcome<T> = { ok: true; data: AppData; value: T } | { ok: false; error: string };

export interface MutationContext {
  now: string;
  createId: () => string;
}

function fail<T>(error: string): MutationOutcome<T> {
  return { ok: false, error };
}

function validateTeamInput(input: TeamInput, otherTeams: readonly Team[]): string | null {
  const name = normalizeName(input.name);
  if (!name) return '팀 이름을 입력해주세요.';
  if (name.length > DATA_LIMITS.teamName) return `팀 이름은 ${DATA_LIMITS.teamName}자 이내로 입력해주세요.`;
  if (otherTeams.some((team) => nameKey(team.name) === nameKey(name))) return '이미 같은 이름의 팀이 있어요.';
  if (!isTeamColor(input.color)) return '팀 색상을 선택해주세요.';
  if (!isTeamIcon(input.icon)) return '팀 아이콘을 선택해주세요.';
  if (!Number.isInteger(input.defaultMinutes) || input.defaultMinutes < 1 || input.defaultMinutes > DATA_LIMITS.maxMinutes) {
    return '기본 운동 시간을 1분 이상으로 선택해주세요.';
  }
  return null;
}

/** 이름·팀·최초 등록 완료 상태를 한 번에 반영한다. */
export function completeOnboarding(data: AppData, input: { name: string; teams: TeamInput[] }, context: MutationContext): MutationOutcome<void> {
  const name = normalizeName(input.name);
  if (!name) return fail('이름을 입력해주세요.');
  if (name.length > DATA_LIMITS.userName) return fail(`이름은 ${DATA_LIMITS.userName}자 이내로 입력해주세요.`);
  if (input.teams.length === 0) return fail('팀을 하나 이상 등록해주세요.');
  const teams: Team[] = [...data.teams];
  for (const teamInput of input.teams) {
    const error = validateTeamInput(teamInput, teams);
    if (error) return fail(error);
    teams.push({
      id: context.createId(),
      name: normalizeName(teamInput.name),
      color: teamInput.color.toLowerCase(),
      icon: teamInput.icon,
      defaultMinutes: teamInput.defaultMinutes,
      active: true,
      createdAt: context.now,
    });
  }
  return { ok: true, value: undefined, data: { ...data, onboarded: true, user: { name }, teams } };
}

export function updateUserName(data: AppData, rawName: string): MutationOutcome<void> {
  const name = normalizeName(rawName);
  if (!name) return fail('이름을 입력해주세요.');
  if (name.length > DATA_LIMITS.userName) return fail(`이름은 ${DATA_LIMITS.userName}자 이내로 입력해주세요.`);
  return { ok: true, value: undefined, data: { ...data, user: { name } } };
}

export function addTeam(data: AppData, input: TeamInput, context: MutationContext): MutationOutcome<Team> {
  if (data.teams.length >= DATA_LIMITS.maxTeams) return fail('팀은 최대 50개까지 등록할 수 있어요.');
  const error = validateTeamInput(input, data.teams);
  if (error) return fail(error);
  const team: Team = {
    id: context.createId(),
    name: normalizeName(input.name),
    color: input.color.toLowerCase(),
    icon: input.icon,
    defaultMinutes: input.defaultMinutes,
    active: true,
    createdAt: context.now,
  };
  return { ok: true, value: team, data: { ...data, teams: [...data.teams, team] } };
}

/** 팀 ID는 바꾸지 않는다. 기본 시간을 바꿔도 과거 기록의 실제 시간은 그대로다. */
export function updateTeam(data: AppData, teamId: TeamId, input: TeamInput & { active: boolean }): MutationOutcome<Team> {
  const current = data.teams.find((team) => team.id === teamId);
  if (!current) return fail('팀을 찾을 수 없어요.');
  const error = validateTeamInput(input, data.teams.filter((team) => team.id !== teamId));
  if (error) return fail(error);
  if (!input.active && current.active && data.teams.filter((team) => team.active).length <= 1) {
    return fail('활동 중인 팀이 최소 1개는 있어야 해요.');
  }
  const updated: Team = {
    ...current,
    name: normalizeName(input.name),
    color: input.color.toLowerCase(),
    icon: input.icon,
    defaultMinutes: input.defaultMinutes,
    active: input.active,
  };
  return { ok: true, value: updated, data: { ...data, teams: data.teams.map((team) => (team.id === teamId ? updated : team)) } };
}

/** 숨김은 활동 목록에서만 빼는 것이며 기록은 지우지 않는다. */
export function setTeamActive(data: AppData, teamId: TeamId, active: boolean): MutationOutcome<Team> {
  const current = data.teams.find((team) => team.id === teamId);
  if (!current) return fail('팀을 찾을 수 없어요.');
  return updateTeam(data, teamId, { name: current.name, color: current.color, icon: current.icon, defaultMinutes: current.defaultMinutes, active });
}

/** 같은 ID로 다시 저장하면 덮어쓰므로, 저장 버튼을 여러 번 눌러도 기록이 늘지 않는다. */
export function saveRecord(data: AppData, recordId: RecordId, input: RecordInput, context: MutationContext): MutationOutcome<{ record: HockeyRecord; created: boolean }> {
  const team = data.teams.find((item) => item.id === input.teamId);
  if (!team) return fail('선택한 팀을 찾을 수 없어요.');
  const existing = data.records.find((record) => record.id === recordId);
  const record = buildRecord(input, {
    id: recordId,
    createdAt: existing?.createdAt ?? context.now,
    updatedAt: context.now,
  });
  const checked = validateRecordShape(record, new Set(data.teams.map((item) => item.id)));
  if (!checked.ok) return fail(checked.errors[0] ?? '기록 내용을 확인해주세요.');
  const records = existing
    ? data.records.map((item) => (item.id === recordId ? checked.value : item))
    : [...data.records, checked.value];
  return { ok: true, value: { record: checked.value, created: !existing }, data: { ...data, records } };
}

/** 붙여 넣은 이전 기록을 한 번에 넣는다. 하나라도 형식이 틀리면 아무것도 넣지 않는다. */
export function importRecords(
  data: AppData,
  inputs: readonly RecordInput[],
  context: MutationContext,
  newTeams: readonly (TeamInput & { id: TeamId })[] = [],
): MutationOutcome<{ records: HockeyRecord[]; teams: Team[] }> {
  if (inputs.length === 0) return fail('넣을 기록이 없어요.');
  if (data.records.length + inputs.length > DATA_LIMITS.maxRecords) return fail(`기록은 ${DATA_LIMITS.maxRecords}개까지 저장할 수 있어요.`);
  if (data.teams.length + newTeams.length > DATA_LIMITS.maxTeams) return fail(`팀은 최대 ${DATA_LIMITS.maxTeams}개까지 등록할 수 있어요.`);
  // 처음 보는 팀을 같이 만든다 (임시 id → 새 id). 하나라도 틀리면 아무것도 넣지 않는다.
  const teams: Team[] = [...data.teams];
  const madeTeams: Team[] = [];
  const idMap = new Map<TeamId, TeamId>();
  for (const { id: tempId, ...teamInput } of newTeams) {
    const error = validateTeamInput(teamInput, teams);
    if (error) return fail(`${teamInput.name} 팀을 만들지 못했어요. ${error}`);
    const team: Team = {
      id: context.createId(),
      name: normalizeName(teamInput.name),
      color: teamInput.color.toLowerCase(),
      icon: teamInput.icon,
      defaultMinutes: teamInput.defaultMinutes,
      active: true,
      createdAt: context.now,
    };
    teams.push(team);
    madeTeams.push(team);
    idMap.set(tempId, team.id);
  }
  const teamIds = new Set(teams.map((team) => team.id));
  const added: HockeyRecord[] = [];
  for (const raw of inputs) {
    const input = { ...raw, teamId: idMap.get(raw.teamId) ?? raw.teamId };
    const record = buildRecord(input, { id: context.createId(), createdAt: context.now, updatedAt: context.now });
    const checked = validateRecordShape(record, teamIds);
    if (!checked.ok) return fail(`${input.date} 기록을 넣지 못했어요. ${checked.errors[0] ?? ''}`.trim());
    added.push(checked.value);
  }
  return { ok: true, value: { records: added, teams: madeTeams }, data: { ...data, teams, records: [...data.records, ...added] } };
}

/** 여러 기록을 한 번에 지운다 (붙여 넣기 되돌리기) */
export function deleteRecords(data: AppData, recordIds: readonly RecordId[], teamIds: readonly TeamId[] = []): MutationOutcome<number> {
  const ids = new Set(recordIds);
  const records = data.records.filter((record) => !ids.has(record.id));
  // 같이 만든 팀은 남은 기록이 없을 때만 지운다 (되돌리기)
  const drop = new Set(teamIds.filter((teamId) => !records.some((record) => record.teamId === teamId)));
  const teams = drop.size > 0 && data.teams.length > drop.size ? data.teams.filter((team) => !drop.has(team.id)) : data.teams;
  return { ok: true, value: data.records.length - records.length, data: { ...data, teams, records } };
}

export function deleteRecord(data: AppData, recordId: RecordId): MutationOutcome<HockeyRecord> {
  const existing = data.records.find((record) => record.id === recordId);
  if (!existing) return fail('이미 삭제된 기록이에요.');
  return { ok: true, value: existing, data: { ...data, records: data.records.filter((record) => record.id !== recordId) } };
}

/**
 * 팀 미정 기록을 한 번에 한 팀으로 옮긴다. 옮길 팀이 없으면 그 이름으로 새로 만든다.
 * 옮긴 기록은 사람이 고친 것으로 보아(updatedAt) 캘린더가 다시 바꾸지 않는다. 비게 된 팀(팀 미정)은 지운다.
 */
export function moveTeamRecords(
  data: AppData,
  fromTeamIds: readonly TeamId[],
  target: { teamId: TeamId } | { input: TeamInput },
  context: MutationContext,
): MutationOutcome<{ team: Team; moved: number }> {
  const from = new Set(fromTeamIds);
  let teams: Team[] = [...data.teams];
  let team: Team | undefined;
  if ('teamId' in target) {
    team = teams.find((item) => item.id === target.teamId);
    if (!team) return fail('옮길 팀을 찾지 못했어요.');
    if (from.has(team.id)) return fail('다른 팀을 골라 주세요.');
  } else {
    const error = validateTeamInput(target.input, teams);
    if (error) return fail(error);
    if (teams.length >= DATA_LIMITS.maxTeams + from.size) return fail(`팀은 최대 ${DATA_LIMITS.maxTeams}개까지 등록할 수 있어요.`);
    team = {
      id: context.createId(),
      name: normalizeName(target.input.name),
      color: target.input.color.toLowerCase(),
      icon: target.input.icon,
      defaultMinutes: target.input.defaultMinutes,
      active: true,
      createdAt: context.now,
    };
    teams.push(team);
  }
  const targetId = team.id;
  let moved = 0;
  const records = data.records.map((record) => {
    if (!from.has(record.teamId)) return record;
    moved += 1;
    return { ...record, teamId: targetId, updatedAt: context.now };
  });
  if (moved === 0) return fail('옮길 기록이 없어요.');
  // 비게 된 팀은 지운다
  teams = teams.filter((item) => !from.has(item.id) || records.some((record) => record.teamId === item.id));
  return { ok: true, value: { team, moved }, data: { ...data, teams, records } };
}

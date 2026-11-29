import { DATA_LIMITS } from '../../../domain/appDataSchema';
import type { TeamIconId } from '../../../domain/teamIcons';
import { nameKey, normalizeName } from '../../../utils/text';

export interface TeamFormValue {
  name: string;
  color: string;
  icon: TeamIconId;
  defaultMinutes: number;
}

export interface TeamFormErrors {
  name?: string;
  defaultMinutes?: string;
}

export function validateTeamForm(value: TeamFormValue, otherTeamNames: readonly string[]): TeamFormErrors {
  const errors: TeamFormErrors = {};
  const name = normalizeName(value.name);
  if (!name) errors.name = '팀 이름을 입력해주세요.';
  else if (name.length > DATA_LIMITS.teamName) errors.name = `팀 이름은 ${DATA_LIMITS.teamName}자 이내로 입력해주세요.`;
  else if (otherTeamNames.some((other) => nameKey(other) === nameKey(name))) errors.name = '이미 같은 이름의 팀이 있어요.';
  if (!Number.isInteger(value.defaultMinutes) || value.defaultMinutes < 1) errors.defaultMinutes = '기본 운동 시간을 1분 이상으로 선택해주세요.';
  return errors;
}

export function hasTeamFormErrors(errors: TeamFormErrors): boolean {
  return Boolean(errors.name || errors.defaultMinutes);
}

export const DEFAULT_TEAM_MINUTES = 90;

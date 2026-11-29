import { useCallback, useSyncExternalStore } from 'react';
import { useHockeyData, type ActionResult } from '../../../state/useHockeyData';
import { createId } from '../../../utils/id';
import { isTeamIcon, nextTeamIcon } from '../../../domain/teamIcons';
import { findTeamPreset } from '../../../domain/teamPresets';
import { normalizeName } from '../../../utils/text';
import { hasTeamFormErrors, validateTeamForm, type TeamFormErrors, type TeamFormValue } from '../../teams/utils/teamValidation';

/**
 * 최초 등록 중인 이름과 팀 초안.
 * 이름 화면과 팀 화면이 같은 초안을 보도록 모듈 단위로 보관하고,
 * 새로고침에 대비해 sessionStorage에도 남긴다. (이 단계에서는 앱 데이터에 저장하지 않음)
 */

export interface OnboardingTeamDraft extends TeamFormValue {
  draftId: string;
}

export interface OnboardingDraft {
  name: string;
  teams: OnboardingTeamDraft[];
}

const STORAGE_KEY = 'hockey-journal:onboarding-draft';
const EMPTY: OnboardingDraft = { name: '', teams: [] };

function readStored(): OnboardingDraft {
  try {
    const raw = typeof window === 'undefined' ? null : window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<OnboardingDraft>;
    const valid = Array.isArray(parsed.teams)
      ? parsed.teams.filter(
          (team): team is OnboardingTeamDraft =>
            typeof team?.draftId === 'string' && typeof team.name === 'string' && typeof team.color === 'string' && Number.isInteger(team.defaultMinutes),
        )
      : [];
    // 아이콘이 생기기 전에 저장된 초안의 팀은 버리지 않고 아이콘을 채운다.
    const used: string[] = valid.flatMap((team) => (isTeamIcon(team.icon) ? [team.icon] : []));
    const teams = valid.map((team) => {
      if (isTeamIcon(team.icon)) return team;
      const preset = findTeamPreset(team.name);
      const icon = preset?.icon ?? nextTeamIcon(used);
      used.push(icon);
      return { ...team, icon, color: preset?.color ?? team.color };
    });
    return { name: typeof parsed.name === 'string' ? parsed.name : '', teams };
  } catch {
    return EMPTY;
  }
}

let draftState: OnboardingDraft = readStored();
const listeners = new Set<() => void>();

function setDraft(next: OnboardingDraft): void {
  draftState = next;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* 메모리에만 유지 */
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export type TeamDraftResult = { ok: true; team: OnboardingTeamDraft } | { ok: false; errors: TeamFormErrors };

export function useOnboarding() {
  const draft = useSyncExternalStore(subscribe, () => draftState, () => draftState);
  const { actions } = useHockeyData();

  const setName = useCallback((name: string) => setDraft({ ...draftState, name: normalizeName(name) }), []);

  const addTeam = useCallback((value: TeamFormValue): TeamDraftResult => {
    const errors = validateTeamForm(value, draftState.teams.map((team) => team.name));
    if (hasTeamFormErrors(errors)) return { ok: false, errors };
    const team: OnboardingTeamDraft = { draftId: createId(), name: normalizeName(value.name), color: value.color, icon: value.icon, defaultMinutes: value.defaultMinutes };
    setDraft({ ...draftState, teams: [...draftState.teams, team] });
    return { ok: true, team };
  }, []);

  const updateTeam = useCallback((draftId: string, value: TeamFormValue): TeamDraftResult => {
    const others = draftState.teams.filter((team) => team.draftId !== draftId);
    const errors = validateTeamForm(value, others.map((team) => team.name));
    if (hasTeamFormErrors(errors)) return { ok: false, errors };
    const team: OnboardingTeamDraft = { draftId, name: normalizeName(value.name), color: value.color, icon: value.icon, defaultMinutes: value.defaultMinutes };
    setDraft({ ...draftState, teams: draftState.teams.map((item) => (item.draftId === draftId ? team : item)) });
    return { ok: true, team };
  }, []);

  const removeTeam = useCallback((draftId: string) => {
    setDraft({ ...draftState, teams: draftState.teams.filter((team) => team.draftId !== draftId) });
  }, []);

  /** 이름·팀·최초 등록 완료 상태를 한 번의 저장 작업으로 반영한다. */
  const complete = useCallback(async (): Promise<ActionResult> => {
    const current = draftState;
    const result = await actions.completeOnboarding({
      name: current.name,
      teams: current.teams.map(({ name, color, icon, defaultMinutes }) => ({ name, color, icon, defaultMinutes })),
    });
    if (result.ok) setDraft(EMPTY);
    return result;
  }, [actions]);

  return { draft, setName, addTeam, updateTeam, removeTeam, complete };
}

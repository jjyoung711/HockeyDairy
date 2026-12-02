import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { emptyAppData, type AppData } from '../domain/types';
import { parseAppData } from '../domain/appDataSchema';
import { findTeamPreset } from '../domain/teamPresets';
import { storageService as defaultStorage, type LoadOutcome, type SaveOutcome, type StorageService } from '../services/storageService';
import { createId } from '../utils/id';
import * as mutations from './dataMutations';
import { HockeyDataContext, type ActionResult, type HockeyDataActions, type HockeyDataContextValue } from './useHockeyData';

interface ProviderState {
  status: 'loading' | 'ready';
  data: AppData;
  loadNotice: string | null;
}

/** 예전 앱 기본 시간 (블랙핑크·퀸즈 80분, 캐피탈스 120분으로 정하기 전) */
const OLD_DEFAULT_MINUTES = 90;
const PRESET_MINUTES_FLAG = 'hockey-journal:preset-minutes:v1';

function presetMinutesDone(): boolean {
  try {
    return window.localStorage.getItem(PRESET_MINUTES_FLAG) === '1';
  } catch {
    return true;
  }
}

function markPresetMinutesDone() {
  try {
    window.localStorage.setItem(PRESET_MINUTES_FLAG, '1');
  } catch {
    /* 저장하지 못해도 앱은 그대로 */
  }
}

/**
 * 한 번만: 블랙핑크·퀸즈·캐피탈스 팀 시간이 예전 기본값(1시간 30분) 그대로면 정해 둔 시간(80분·80분·120분)으로.
 * 사용자가 바꿔 둔 시간은 그대로 둔다.
 */
export function withPresetMinutes(data: AppData): AppData | null {
  let changed = false;
  const teams = data.teams.map((team) => {
    const minutes = findTeamPreset(team.name)?.defaultMinutes;
    if (!minutes || team.defaultMinutes !== OLD_DEFAULT_MINUTES || minutes === team.defaultMinutes) return team;
    changed = true;
    return { ...team, defaultMinutes: minutes };
  });
  return changed ? { ...data, teams } : null;
}

function saveErrorMessage(outcome: Exclude<SaveOutcome, { ok: true }>): string {
  return outcome.reason === 'quota'
    ? '저장 공간이 부족해 저장하지 못했어요. 백업 후 오래된 데이터를 정리해주세요.'
    : '저장하지 못했어요. 다시 시도해주세요.';
}

function dataFromLoad(outcome: LoadOutcome): { data: AppData; notice: string | null } {
  if (outcome.status === 'ok') return { data: outcome.data, notice: null };
  if (outcome.status === 'corrupt') {
    return { data: emptyAppData(), notice: '저장된 데이터를 읽지 못해 새로 시작해요. 이전 데이터는 따로 보관했어요.' };
  }
  return { data: emptyAppData(), notice: null };
}

export function HockeyDataProvider({ children, storage = defaultStorage }: { children: ReactNode; storage?: StorageService }) {
  const [state, setState] = useState<ProviderState>({ status: 'loading', data: emptyAppData(), loadNotice: null });
  const stateRef = useRef(state);
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());

  const commitState = useCallback((next: ProviderState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const loadData = useCallback(async () => dataFromLoad(await storage.load()), [storage]);

  // 최초 로딩: 끝나기 전에는 status가 'loading'이라 화면이 등록 여부를 잘못 판단하지 않는다.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const loaded = await loadData();
      if (cancelled) return;
      commitState({ status: 'ready', data: loaded.data, loadNotice: loaded.notice });
    })();
    return () => {
      cancelled = true;
    };
  }, [loadData, commitState]);

  // 다른 탭에서 바뀐 내용 반영
  useEffect(
    () =>
      storage.subscribe(() => {
        void (async () => {
          if (stateRef.current.status !== 'ready') return;
          const loaded = await loadData();
          commitState({ ...stateRef.current, data: loaded.data });
        })();
      }),
    [storage, loadData, commitState],
  );

  /** 변경 작업을 순서대로 실행: 계산 → 저장 → 성공 시에만 상태 반영 */
  const runMutation = useCallback(
    <T,>(mutate: (data: AppData) => mutations.MutationOutcome<T>): Promise<ActionResult<T>> => {
      const task = async (): Promise<ActionResult<T>> => {
        const current = stateRef.current;
        if (current.status !== 'ready') return { ok: false, error: '데이터를 불러오는 중이에요.' };
        const outcome = mutate(current.data);
        if (!outcome.ok) return { ok: false, error: outcome.error };
        const saved = await storage.save(outcome.data);
        if (!saved.ok) return { ok: false, error: saveErrorMessage(saved) };
        commitState({ ...stateRef.current, data: outcome.data });
        return { ok: true, value: outcome.value };
      };
      const run = queueRef.current.then(task, task);
      queueRef.current = run.catch(() => undefined);
      return run;
    },
    [storage, commitState],
  );

  // 한 번만: 정해 둔 팀 시간으로 (블랙핑크·퀸즈 80분, 캐피탈스 120분). 다른 변경과 겹치지 않게 같은 줄에 세운다
  const presetChecked = useRef(false);
  useEffect(() => {
    if (state.status !== 'ready' || presetChecked.current) return;
    presetChecked.current = true;
    if (presetMinutesDone()) return;
    void runMutation((data) => {
      const next = withPresetMinutes(data);
      return next ? { ok: true, data: next, value: undefined } : { ok: false, error: 'unchanged' };
    }).then(() => markPresetMinutesDone());
  }, [state.status, runMutation]);

  const context = useCallback(() => ({ now: new Date().toISOString(), createId }), []);

  const actions = useMemo<HockeyDataActions>(
    () => ({
      completeOnboarding: (input) => runMutation((data) => mutations.completeOnboarding(data, input, context())),
      updateUserName: (name) => runMutation((data) => mutations.updateUserName(data, name)),
      addTeam: (input) => runMutation((data) => mutations.addTeam(data, input, context())),
      updateTeam: (teamId, input) => runMutation((data) => mutations.updateTeam(data, teamId, input)),
      setTeamActive: (teamId, active) => runMutation((data) => mutations.setTeamActive(data, teamId, active)),
      saveRecord: (recordId, input) => runMutation((data) => mutations.saveRecord(data, recordId, input, context())),
      deleteRecord: (recordId) => runMutation((data) => mutations.deleteRecord(data, recordId)),
      importRecords: (inputs, newTeams) => runMutation((data) => mutations.importRecords(data, inputs, context(), newTeams)),
      deleteRecords: (recordIds, teamIds) => runMutation((data) => mutations.deleteRecords(data, recordIds, teamIds)),
      moveTeamRecords: (fromTeamIds, target) => runMutation((data) => mutations.moveTeamRecords(data, fromTeamIds, target, context())),
      replaceAllData: (next) =>
        runMutation(() => {
          const checked = parseAppData(next);
          if (!checked.ok) return { ok: false, error: checked.errors[0] ?? '백업 데이터가 올바르지 않아요.' };
          return { ok: true, data: checked.value, value: undefined };
        }),
      resetAllData: () => runMutation(() => ({ ok: true, data: emptyAppData(), value: undefined })),
    }),
    [runMutation, context],
  );

  const dismissLoadNotice = useCallback(() => {
    if (stateRef.current.loadNotice) commitState({ ...stateRef.current, loadNotice: null });
  }, [commitState]);

  const value = useMemo<HockeyDataContextValue>(
    () => ({
      status: state.status,
      data: state.data,
      storagePersistent: storage.isPersistent(),
      loadNotice: state.loadNotice,
      dismissLoadNotice,
      actions,
    }),
    [state, storage, dismissLoadNotice, actions],
  );

  return <HockeyDataContext.Provider value={value}>{children}</HockeyDataContext.Provider>;
}

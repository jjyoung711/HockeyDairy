import { MATCH_DEFAULT_MINUTES } from '../../../domain/recordKinds';
import { useCallback, useMemo, useRef, useState } from 'react';
import type { HockeyRecord, RecordKind, SkillId, Team } from '../../../domain/types';
import { getTrainingAllocation } from '../../../domain/trainingTime';
import { getMatchResultOrNull } from '../../../domain/matchResult';
import { useHockeyData } from '../../../state/useHockeyData';
import { createId } from '../../../utils/id';
import { preferences } from '../../../services/preferences';
import { createInitialDraft, effectiveDraftKey, effectiveSkillMinutes, type RecordDraft, type RecordEditorMode } from '../utils/recordDraft';
import { firstErrorField, validateRecordDraft, type RecordFieldErrors, type RecordFieldKey } from '../utils/recordValidation';

/**
 * 작성·수정 중인 폼 상태, 검증, 제출 처리.
 * 저장 요청을 공통 데이터 액션과 연결하는 유일한 위치이며, 저장 전에는 전역 기록을 바꾸지 않는다.
 */

export type SubmitOutcome =
  | { ok: true; record: HockeyRecord; created: boolean; dateChanged: boolean }
  | { ok: false; reason: 'busy' }
  | { ok: false; reason: 'invalid'; field: RecordFieldKey | null }
  | { ok: false; reason: 'failed'; message: string };

export type RemoveOutcome = { ok: true; record: HockeyRecord } | { ok: false; reason: 'busy' } | { ok: false; reason: 'failed'; message: string };

interface UseRecordFormOptions {
  mode: RecordEditorMode;
  teams: readonly Team[];
  opponentSuggestions: readonly string[];
}

export function useRecordForm({ mode, teams, opponentSuggestions }: UseRecordFormOptions) {
  const { actions } = useHockeyData();
  const [initial] = useState<RecordDraft>(() => createInitialDraft(mode, teams, preferences.getSkillTimes()));
  const [draft, setDraft] = useState<RecordDraft>(initial);
  const [showErrors, setShowErrors] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // 새 기록의 ID는 폼을 열 때 한 번만 만든다. 저장을 여러 번 눌러도 같은 기록을 덮어쓸 뿐 늘어나지 않는다.
  const recordIdRef = useRef(mode.kind === 'edit' ? mode.record.id : createId());
  // 기존 기록은 저장된 실제 시간을 우선하므로 팀을 바꿔도 기본 시간으로 덮어쓰지 않는다.
  const timeTouchedRef = useRef(mode.kind === 'edit');
  const busyRef = useRef(false);
  const doneRef = useRef(false);

  const context = useMemo(
    () => ({ teamIds: new Set(teams.map((team) => team.id)), knownOpponents: opponentSuggestions }),
    [teams, opponentSuggestions],
  );
  const validation = useMemo(() => validateRecordDraft(draft, context), [draft, context]);
  const errors: RecordFieldErrors = showErrors ? validation.errors : {};
  const effectiveSkills = useMemo(() => effectiveSkillMinutes(draft), [draft]);
  const allocation = useMemo(() => getTrainingAllocation(draft.totalMinutes, effectiveSkills), [draft.totalMinutes, effectiveSkills]);
  const result = getMatchResultOrNull(draft.myScore, draft.opponentScore);
  const isDirty = useMemo(() => effectiveDraftKey(draft) !== effectiveDraftKey(initial), [draft, initial]);
  const selectedTeam = teams.find((team) => team.id === draft.teamId) ?? null;

  const patch = useCallback((changes: Partial<RecordDraft>) => setDraft((current) => ({ ...current, ...changes })), []);

  const selectTeam = useCallback(
    (teamId: string) => {
      const team = teams.find((item) => item.id === teamId);
      if (!team) return;
      setDraft((current) => {
        const next = { ...current, teamId };
        if (mode.kind === 'new' && !timeTouchedRef.current) next.totalMinutes = current.kind === 'match' ? MATCH_DEFAULT_MINUTES : team.defaultMinutes;
        return next;
      });
    },
    [teams, mode.kind],
  );

  const setTotalMinutes = useCallback(
    (minutes: number) => {
      timeTouchedRef.current = true;
      patch({ totalMinutes: minutes });
    },
    [patch],
  );

  // 새 기록에서 시간을 직접 바꾸지 않았다면: 경기는 1시간, 훈련은 팀 기본 시간
  const setKind = useCallback(
    (kind: RecordKind) =>
      setDraft((current) => {
        const next = { ...current, kind };
        if (mode.kind === 'new' && !timeTouchedRef.current) {
          const team = teams.find((item) => item.id === current.teamId);
          if (kind === 'match') next.totalMinutes = MATCH_DEFAULT_MINUTES;
          else if (team) next.totalMinutes = team.defaultMinutes;
        }
        return next;
      }),
    [mode.kind, teams],
  );
  const setDate = useCallback((date: string) => patch({ date }), [patch]);
  const setMemo = useCallback((memo: string) => patch({ memo }), [patch]);
  const setOpponentName = useCallback((opponentName: string) => patch({ opponentName }), [patch]);
  const setMyScore = useCallback((myScore: number | null) => patch({ myScore }), [patch]);
  const setOpponentScore = useCallback((opponentScore: number | null) => patch({ opponentScore }), [patch]);
  const setMyGoals = useCallback((myGoals: number) => patch({ myGoals }), [patch]);
  const setMyPenalties = useCallback((myPenalties: number) => patch({ myPenalties }), [patch]);

  /** 체크하면 0분으로 시작, 해제하면 그 기술의 시간도 지운다. */
  const toggleSkill = useCallback((skillId: SkillId, checked: boolean) => {
    setDraft((current) => {
      const skillMinutes = { ...current.skillMinutes };
      if (checked) skillMinutes[skillId] = skillMinutes[skillId] ?? 0;
      else delete skillMinutes[skillId];
      return { ...current, skillMinutes };
    });
  }, []);

  /** '시간도 적기' 켜기·끄기. 다음 기록에도 쓰도록 이 기기에 기억한다. (끄더라도 적어 둔 시간은 초안에 남아, 다시 켜면 돌아온다) */
  const setSkillTimes = useCallback(
    (skillTimes: boolean) => {
      preferences.setSkillTimes(skillTimes);
      patch({ skillTimes });
    },
    [patch],
  );

  const setSkillMinutes = useCallback((skillId: SkillId, minutes: number) => {
    setDraft((current) => (skillId in current.skillMinutes ? { ...current, skillMinutes: { ...current.skillMinutes, [skillId]: minutes } } : current));
  }, []);

  const submit = async (): Promise<SubmitOutcome> => {
    if (busyRef.current || doneRef.current) return { ok: false, reason: 'busy' };
    setShowErrors(true);
    if (!validation.ok) return { ok: false, reason: 'invalid', field: firstErrorField(validation.errors) };
    busyRef.current = true;
    setSubmitting(true);
    const saved = await actions.saveRecord(recordIdRef.current, validation.input);
    busyRef.current = false;
    if (!saved.ok) {
      setSubmitting(false);
      return { ok: false, reason: 'failed', message: saved.error };
    }
    doneRef.current = true;
    return { ok: true, record: saved.value.record, created: saved.value.created, dateChanged: saved.value.record.date !== initial.date };
  };

  const remove = async (): Promise<RemoveOutcome> => {
    if (mode.kind !== 'edit' || busyRef.current || doneRef.current) return { ok: false, reason: 'busy' };
    busyRef.current = true;
    setSubmitting(true);
    const removed = await actions.deleteRecord(mode.record.id);
    busyRef.current = false;
    if (!removed.ok) {
      setSubmitting(false);
      return { ok: false, reason: 'failed', message: removed.error };
    }
    doneRef.current = true;
    return { ok: true, record: removed.value };
  };

  return {
    draft,
    errors,
    allocation,
    result,
    isDirty,
    submitting,
    selectedTeam,
    isNew: mode.kind === 'new',
    setDate,
    selectTeam,
    setKind,
    setTotalMinutes,
    setMemo,
    toggleSkill,
    setSkillTimes,
    setSkillMinutes,
    setOpponentName,
    setMyScore,
    setOpponentScore,
    setMyGoals,
    setMyPenalties,
    submit,
    remove,
  };
}

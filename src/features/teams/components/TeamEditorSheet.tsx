import { useMemo, useState } from 'react';
import type { TeamIconId } from '../../../domain/teamIcons';
import { BottomSheet } from '../../../components/ui/BottomSheet';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import type { Team } from '../../../domain/types';
import type { ActionResult } from '../../../state/useHockeyData';
import { useUnsavedChangesGuard } from '../../../routing/useUnsavedChangesGuard';
import { normalizeName } from '../../../utils/text';
import { TeamForm } from './TeamForm';
import { DEFAULT_TEAM_MINUTES, hasTeamFormErrors, validateTeamForm, type TeamFormErrors, type TeamFormValue } from '../utils/teamValidation';

export type TeamEditorMode = { kind: 'new'; suggestedColor: string; suggestedIcon: TeamIconId } | { kind: 'edit'; team: Team; recordCount: number };

interface TeamEditorSheetProps {
  mode: TeamEditorMode;
  otherTeamNames: readonly string[];
  /** 마지막 활동 팀이면 숨길 수 없다. */
  canDeactivate: boolean;
  onSave: (value: TeamFormValue & { active: boolean }) => Promise<ActionResult<Team>>;
  onSaved: (team: Team) => void;
  onClose: () => void;
}

/** 팀 추가·수정 바텀시트. 입력은 TeamForm을 재사용하고, 저장은 상위가 넘긴 공통 데이터 액션으로 한다. */
export function TeamEditorSheet({ mode, otherTeamNames, canDeactivate, onSave, onSaved, onClose }: TeamEditorSheetProps) {
  const initial = useMemo<TeamFormValue & { active: boolean }>(
    () =>
      mode.kind === 'edit'
        ? { name: mode.team.name, color: mode.team.color, icon: mode.team.icon, defaultMinutes: mode.team.defaultMinutes, active: mode.team.active }
        : { name: '', color: mode.suggestedColor, icon: mode.suggestedIcon, defaultMinutes: DEFAULT_TEAM_MINUTES, active: true },
    [mode],
  );
  const [value, setValue] = useState(initial);
  const [errors, setErrors] = useState<TeamFormErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const dirty =
    normalizeName(value.name) !== normalizeName(initial.name) ||
    value.color !== initial.color ||
    value.icon !== initial.icon ||
    value.defaultMinutes !== initial.defaultMinutes ||
    value.active !== initial.active;
  const guard = useUnsavedChangesGuard(dirty && !saving);

  const requestClose = () => {
    if (dirty) setConfirmDiscard(true);
    else onClose();
  };

  const submit = async () => {
    if (saving) return;
    const nextErrors = validateTeamForm(value, otherTeamNames);
    setErrors(nextErrors);
    if (hasTeamFormErrors(nextErrors)) return;
    setSaving(true);
    setSaveError(null);
    const result = await onSave(value);
    if (!result.ok) {
      setSaving(false);
      setSaveError(result.error);
      return;
    }
    guard.allowNextNavigation();
    onSaved(result.value);
  };

  const editing = mode.kind === 'edit';

  return (
    <BottomSheet
      open
      title={editing ? '팀 수정' : '팀 추가'}
      onDismiss={requestClose}
      testId="team-editor"
      footer={
        <Button block onClick={submit} busy={saving}>
          저장
        </Button>
      }
    >
      <TeamForm
        value={value}
        onChange={(next) => {
          setValue({ ...value, ...next });
          if (errors.name || errors.defaultMinutes) setErrors(validateTeamForm({ ...value, ...next }, otherTeamNames));
        }}
        errors={errors}
        idPrefix="team-editor"
        takenNames={otherTeamNames}
        autoFocusName={!editing}
        onNameEnter={submit}
      />
      {editing ? (
        <div className="section">
          <div className="switch-row">
            <span className="switch-text">
              <span className="switch-title" id="team-active-label">
                팀 숨기기
              </span>
              <span className="switch-desc">기록 {mode.recordCount}개는 그대로, 새 기록에서만 빠져요</span>
            </span>
            <button
              type="button"
              role="switch"
              className="switch"
              aria-checked={!value.active}
              aria-labelledby="team-active-label"
              disabled={value.active && !canDeactivate}
              onClick={() => setValue({ ...value, active: !value.active })}
            />
          </div>
          {value.active && !canDeactivate ? <p className="field-hint">활동 중인 팀이 최소 1개는 있어야 해요.</p> : null}
        </div>
      ) : null}
      {saveError ? (
        <p className="field-error section" role="alert">
          {saveError}
        </p>
      ) : null}
      <ConfirmDialog
        open={guard.isBlocked || confirmDiscard}
        title="변경사항을 버릴까요?"
        message="저장하지 않은 팀 정보가 사라져요."
        confirmLabel="버리기"
        cancelLabel="계속 작성"
        tone="danger"
        onCancel={() => {
          setConfirmDiscard(false);
          guard.keepEditing();
        }}
        onConfirm={() => {
          if (guard.isBlocked) {
            guard.discardAndLeave();
          } else {
            setConfirmDiscard(false);
            guard.allowNextNavigation();
            onClose();
          }
        }}
      />
    </BottomSheet>
  );
}

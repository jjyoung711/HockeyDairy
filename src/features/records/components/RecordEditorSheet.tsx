import { useState } from 'react';
import { BottomSheet } from '../../../components/ui/BottomSheet';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Icon } from '../../../components/ui/Icon';
import type { HockeyRecord, Team } from '../../../domain/types';
import { useUnsavedChangesGuard } from '../../../routing/useUnsavedChangesGuard';
import { useRecordForm } from '../hooks/useRecordForm';
import type { RecordEditorMode } from '../utils/recordDraft';
import type { RecordFieldKey } from '../utils/recordValidation';
import { MatchFields } from './MatchFields';
import { RecordCommonFields } from './RecordCommonFields';
import { TrainingFields } from './TrainingFields';
import '../records.css';

export interface RecordEditorSheetProps {
  mode: RecordEditorMode;
  teams: readonly Team[];
  opponentSuggestions: readonly string[];
  onSaved: (record: HockeyRecord, info: { created: boolean; dateChanged: boolean }) => void;
  /** 삭제 직전: 상위가 복귀 목적지를 확보한다. */
  onDeleteStart: () => void;
  onDeleteCancel: () => void;
  onDeleted: (record: HockeyRecord) => void;
  onClose: () => void;
}

function scrollToField(field: RecordFieldKey) {
  const element = document.getElementById(`record-field-${field}`);
  if (!element) return;
  element.scrollIntoView({ block: 'center', behavior: 'smooth' });
  const focusable = element.querySelector<HTMLElement>('input, button, textarea');
  focusable?.focus({ preventScroll: true });
}

/**
 * 기록 작성·수정 화면 조합과 저장·취소·삭제 버튼 배치.
 * 라우트는 직접 바꾸지 않고, 결과를 상위(모달 컨트롤러)에 알린다.
 */
export function RecordEditorSheet({ mode, teams, opponentSuggestions, onSaved, onDeleteStart, onDeleteCancel, onDeleted, onClose }: RecordEditorSheetProps) {
  const form = useRecordForm({ mode, teams, opponentSuggestions });
  const guard = useUnsavedChangesGuard(form.isDirty && !form.submitting);
  const [confirm, setConfirm] = useState<null | 'discard' | 'delete'>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const isEdit = mode.kind === 'edit';

  const requestClose = () => {
    if (form.isDirty) setConfirm('discard');
    else onClose();
  };

  const handleSubmit = async () => {
    setActionError(null);
    const outcome = await form.submit();
    if (outcome.ok) {
      guard.allowNextNavigation();
      onSaved(outcome.record, { created: outcome.created, dateChanged: outcome.dateChanged });
    } else if (outcome.reason === 'invalid' && outcome.field) {
      const field = outcome.field;
      requestAnimationFrame(() => scrollToField(field));
    } else if (outcome.reason === 'failed') {
      setActionError(outcome.message);
    }
  };

  const handleDelete = async () => {
    onDeleteStart();
    const outcome = await form.remove();
    if (outcome.ok) {
      guard.allowNextNavigation();
      setConfirm(null);
      onDeleted(outcome.record);
      return;
    }
    onDeleteCancel();
    setConfirm(null);
    if (outcome.reason === 'failed') setActionError(outcome.message);
  };

  const { draft } = form;

  return (
    <BottomSheet
      open
      title={isEdit ? '기록 수정' : '새 기록'}
      onDismiss={requestClose}
      testId="record-editor"
      footer={
        <>
          {isEdit ? (
            <Button variant="danger-ghost" onClick={() => setConfirm('delete')} icon={<Icon name="trash" size={20} />} disabled={form.submitting}>
              삭제
            </Button>
          ) : null}
          <Button onClick={handleSubmit} busy={form.submitting}>
            저장
          </Button>
        </>
      }
    >
      <RecordCommonFields
        draft={draft}
        teams={teams}
        errors={form.errors}
        onDateChange={form.setDate}
        onTeamChange={form.selectTeam}
        onKindChange={form.setKind}
        onTotalMinutesChange={form.setTotalMinutes}
        onMemoChange={form.setMemo}
      >
        {draft.kind === 'training' ? (
          <TrainingFields
            skillMinutes={draft.skillMinutes}
            skillTimes={draft.skillTimes}
            allocation={form.allocation}
            error={form.errors.skills}
            onToggleSkill={form.toggleSkill}
            onSkillTimesChange={form.setSkillTimes}
            onSkillMinutesChange={form.setSkillMinutes}
          />
        ) : (
          <MatchFields
            myTeamName={form.selectedTeam?.name ?? '내 팀'}
            opponentName={draft.opponentName}
            myScore={draft.myScore}
            opponentScore={draft.opponentScore}
            result={form.result}
            opponentSuggestions={opponentSuggestions}
            errors={form.errors}
            onOpponentNameChange={form.setOpponentName}
            onMyScoreChange={form.setMyScore}
            onOpponentScoreChange={form.setOpponentScore}
            myGoals={draft.myGoals}
            myPenalties={draft.myPenalties}
            onMyGoalsChange={form.setMyGoals}
            onMyPenaltiesChange={form.setMyPenalties}
          />
        )}
      </RecordCommonFields>
      {actionError ? (
        <p className="field-error section" role="alert">
          {actionError}
        </p>
      ) : null}

      <ConfirmDialog
        open={guard.isBlocked || confirm === 'discard'}
        title="변경사항을 버릴까요?"
        message="저장하지 않은 입력 내용이 사라져요."
        confirmLabel="버리기"
        cancelLabel="계속 작성"
        tone="danger"
        onCancel={() => {
          setConfirm(null);
          guard.keepEditing();
        }}
        onConfirm={() => {
          if (guard.isBlocked) {
            guard.discardAndLeave();
          } else {
            setConfirm(null);
            guard.allowNextNavigation();
            onClose();
          }
        }}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        title="이 기록을 삭제할까요?"
        message="삭제한 기록은 되돌릴 수 없어요. 달력과 통계에서도 바로 빠져요."
        confirmLabel="삭제"
        tone="danger"
        busy={form.submitting}
        onCancel={() => setConfirm(null)}
        onConfirm={handleDelete}
      />
    </BottomSheet>
  );
}

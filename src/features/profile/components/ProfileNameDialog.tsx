import { useState } from 'react';
import { BottomSheet } from '../../../components/ui/BottomSheet';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import type { ActionResult } from '../../../state/useHockeyData';
import { useUnsavedChangesGuard } from '../../../routing/useUnsavedChangesGuard';
import { NameForm } from './NameForm';

interface ProfileNameDialogProps {
  currentName: string;
  onSave: (name: string) => Promise<ActionResult>;
  onSaved: () => void;
  onClose: () => void;
}

/** 이름 수정 모달. 입력 폼은 NameForm을 그대로 재사용한다. */
export function ProfileNameDialog({ currentName, onSave, onSaved, onClose }: ProfileNameDialogProps) {
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const guard = useUnsavedChangesGuard(dirty && !saving);

  const requestClose = () => {
    if (dirty) setConfirmDiscard(true);
    else onClose();
  };

  return (
    <BottomSheet open title="이름" onDismiss={requestClose} testId="profile-dialog">
      <NameForm
        initialName={currentName}
        submitLabel="저장"
        hideLabel
        autoFocus
        busy={saving}
        error={error}
        onDirtyChange={setDirty}
        onSubmit={async (name) => {
          setSaving(true);
          setError(null);
          const result = await onSave(name);
          if (!result.ok) {
            setSaving(false);
            setError(result.error);
            return;
          }
          guard.allowNextNavigation();
          onSaved();
        }}
      />
      <ConfirmDialog
        open={guard.isBlocked || confirmDiscard}
        title="변경사항을 버릴까요?"
        message="수정한 이름이 저장되지 않아요."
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

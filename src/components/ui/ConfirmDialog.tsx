import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button';
import { trapTabKey, useOverlayLayer } from './overlayLayer';
import './ui.css';

/** 삭제·복원·변경사항 폐기 확인용 일시적 확인창. URL을 만들지 않는다. */
export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'default' | 'danger';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog(props: ConfirmDialogProps) {
  if (!props.open || typeof document === 'undefined') return null;
  return createPortal(<DialogLayer {...props} />, document.body);
}

function DialogLayer({ title, message, confirmLabel, cancelLabel = '취소', tone = 'default', busy, onConfirm, onCancel }: ConfirmDialogProps) {
  const baseId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const cancelHandler = useRef(onCancel);
  cancelHandler.current = onCancel;
  const isTopLayer = useOverlayLayer();

  useLayoutEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // 되돌릴 수 없는 동작을 실수로 확정하지 않도록 '취소'에 먼저 초점
    cancelRef.current?.focus({ preventScroll: true });
    return () => {
      if (previouslyFocused && document.contains(previouslyFocused)) previouslyFocused.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTopLayer()) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        cancelHandler.current();
      } else if (event.key === 'Tab') {
        trapTabKey(event, panelRef.current);
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [isTopLayer]);

  return (
    <div className="dialog-root">
      <div className="dialog-backdrop" aria-hidden="true" onClick={() => cancelHandler.current()} />
      <div
        ref={panelRef}
        className="dialog-panel"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${baseId}-title`}
        aria-describedby={message ? `${baseId}-message` : undefined}
        tabIndex={-1}
      >
        <h2 id={`${baseId}-title`} className="dialog-title">
          {title}
        </h2>
        {message ? (
          <div id={`${baseId}-message`} className="dialog-message">
            {message}
          </div>
        ) : null}
        <div className="dialog-actions">
          <Button ref={cancelRef} variant="secondary" onClick={() => cancelHandler.current()} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm} busy={busy}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

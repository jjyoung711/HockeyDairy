import { useEffect, useId, useState, type ReactNode } from 'react';
import { Button } from '../../../components/ui/Button';
import { DATA_LIMITS } from '../../../domain/appDataSchema';
import { normalizeName } from '../../../utils/text';

interface NameFormProps {
  initialName?: string;
  submitLabel: string;
  /** 공백을 정리한 이름을 돌려준다. */
  onSubmit: (name: string) => void;
  autoFocus?: boolean;
  busy?: boolean;
  error?: string | null;
  onDirtyChange?: (dirty: boolean) => void;
  footer?: ReactNode;
  /** 제목이 이미 '이름'을 말할 때 입력칸 이름표는 숨긴다 (읽기 프로그램에는 남김) */
  hideLabel?: boolean;
}

/** 이름 입력·앞뒤 공백 제거·빈 이름 검사. 최초 등록과 이름 수정에서 함께 쓴다. */
export function NameForm({ initialName = '', submitLabel, onSubmit, autoFocus, busy, error, onDirtyChange, footer, hideLabel }: NameFormProps) {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const [name, setName] = useState(initialName);
  const [touched, setTouched] = useState(false);
  const normalized = normalizeName(name);
  const valid = normalized.length > 0 && normalized.length <= DATA_LIMITS.userName;
  const dirty = normalized !== normalizeName(initialName);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const message = error ?? (touched && !valid ? '이름을 입력해주세요.' : null);

  // 폼 제출을 막는 화면(샌드박스 프레임 등)에서도 동작하도록 <form> 대신 버튼·Enter 키로 처리한다.
  const submit = () => {
    setTouched(true);
    if (!valid || busy) return;
    onSubmit(normalized);
  };

  return (
    <div className="name-form">
      <div className="field">
        <label className={hideLabel ? 'visually-hidden' : 'field-label'} htmlFor={inputId}>
          내 이름
        </label>
        <input
          id={inputId}
          className="input"
          value={name}
          placeholder="정지영"
          maxLength={DATA_LIMITS.userName}
          autoComplete="name"
          enterKeyHint="done"
          autoFocus={autoFocus}
          aria-invalid={message ? true : undefined}
          aria-describedby={message ? errorId : undefined}
          onChange={(event) => setName(event.target.value)}
          onBlur={() => setTouched(name.length > 0)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault();
              submit();
            }
          }}
        />
        {message ? (
          <p className="field-error" id={errorId} role="alert">
            {message}
          </p>
        ) : null}
      </div>
      <div className="form-actions">
        <Button block disabled={!valid} busy={busy} onClick={submit}>
          {submitLabel}
        </Button>
        {footer}
      </div>
    </div>
  );
}

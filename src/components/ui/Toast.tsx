import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx } from './cx';
import './ui.css';

type ToastTone = 'default' | 'error';

interface ToastAction {
  label: string;
  onPress: () => void;
}

interface ToastOptions {
  tone?: ToastTone;
  /** 되돌리기처럼 바로 누를 수 있는 단추 (있으면 조금 더 오래 보인다) */
  action?: ToastAction;
}

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  action?: ToastAction;
}

interface ToastContextValue {
  show(message: string, options?: ToastOptions): void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

/** 짧은 안내 메시지. 화면 읽기 프로그램에도 읽히도록 live region에 표시한다. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const sequence = useRef(0);

  const dismiss = useCallback((id: number) => setItems((list) => list.filter((item) => item.id !== id)), []);

  const show = useCallback(
    (message: string, options?: ToastOptions) => {
      sequence.current += 1;
      const id = sequence.current;
      const item: ToastItem = { id, message, tone: options?.tone ?? 'default', ...(options?.action ? { action: options.action } : {}) };
      setItems((list) => [...list.filter((existing) => existing.message !== message), item].slice(-3));
      window.setTimeout(() => dismiss(id), options?.action ? 6000 : 2800);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {typeof document === 'undefined'
        ? null
        : createPortal(
            <div className="toast-viewport" role="status" aria-live="polite">
              {items.map((item) => (
                <div key={item.id} className={cx('toast', item.tone === 'error' && 'toast--error', item.action && 'toast--action')}>
                  <span>{item.message}</span>
                  {item.action ? (
                    <button
                      type="button"
                      className="toast-action"
                      onClick={() => {
                        dismiss(item.id);
                        item.action?.onPress();
                      }}
                    >
                      {item.action.label}
                    </button>
                  ) : null}
                </div>
              ))}
            </div>,
            document.body,
          )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const value = useContext(ToastContext);
  if (!value) throw new Error('useToast는 ToastProvider 안에서만 사용할 수 있어요.');
  return value;
}

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import { cx } from './cx';
import { trapTabKey, useOverlayLayer } from './overlayLayer';
import './ui.css';

/**
 * 공통 바텀시트 (넓은 화면에서는 가운데 대화상자).
 * 열림·닫힘 애니메이션, 스크롤, 포커스 가두기·복귀, Esc, 아래로 끌어 닫기, 가상 키보드 높이를 관리한다.
 * URL이나 데이터 구조는 알지 못한다. 닫기 요청은 onDismiss로만 알린다.
 */

export interface BottomSheetProps {
  open: boolean;
  onDismiss: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  closeLabel?: string;
  className?: string;
  /** 테스트·접근성용 식별자 */
  testId?: string;
}

let openSheetCount = 0;
let lastSheetClosedAt = 0;

export function BottomSheet(props: BottomSheetProps) {
  if (!props.open || typeof document === 'undefined') return null;
  return createPortal(<SheetLayer {...props} />, document.body);
}

function SheetLayer({ onDismiss, title, subtitle, footer, children, closeLabel = '닫기', className, testId }: BottomSheetProps) {
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const panelRef = useRef<HTMLDivElement>(null);
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;
  const isTopLayer = useOverlayLayer();

  // 다른 시트가 방금 닫혔다면(목록 → 편집 전환) 다시 올라오는 애니메이션 없이 바로 보여준다.
  const [instant] = useState(() => Date.now() - lastSheetClosedAt < 350);
  const [entered, setEntered] = useState(instant);
  const [dragOffset, setDragOffset] = useState(0);
  const dragRef = useRef<{ pointerId: number; startY: number; active: boolean } | null>(null);

  useLayoutEffect(() => {
    openSheetCount += 1;
    document.body.classList.add('has-sheet');
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panelRef.current?.focus({ preventScroll: true });
    let frame = 0;
    if (!instant) {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => setEntered(true));
      });
    }
    return () => {
      cancelAnimationFrame(frame);
      openSheetCount -= 1;
      if (openSheetCount <= 0) {
        openSheetCount = 0;
        document.body.classList.remove('has-sheet');
      }
      lastSheetClosedAt = Date.now();
      if (previouslyFocused && document.contains(previouslyFocused)) previouslyFocused.focus({ preventScroll: true });
    };
  }, [instant]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTopLayer()) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        dismissRef.current();
      } else if (event.key === 'Tab') {
        trapTabKey(event, panelRef.current);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isTopLayer]);

  // 가상 키보드가 시트 아래쪽을 가리지 않도록 높이만큼 올린다.
  useEffect(() => {
    const viewport = window.visualViewport;
    const panel = panelRef.current;
    if (!viewport || !panel) return undefined;
    const update = () => {
      const covered = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      panel.style.setProperty('--kb', `${Math.round(covered)}px`);
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, []);

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === 'mouse') return;
    dragRef.current = { pointerId: event.pointerId, startY: event.clientY, active: false };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const distance = event.clientY - drag.startY;
    if (!drag.active) {
      if (distance < 8) return;
      drag.active = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    setDragOffset(Math.max(0, distance));
  };
  const onPointerEnd = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || !drag.active) return;
    const distance = Math.max(0, event.clientY - drag.startY);
    setDragOffset(0);
    if (distance > 110) dismissRef.current();
  };
  const dragHandlers = { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd };

  const panelStyle = dragOffset > 0 ? ({ '--drag': `${dragOffset}px` } as CSSProperties) : undefined;

  return (
    <div className={cx('sheet-root', entered && 'is-open', instant && 'no-anim', dragOffset > 0 && 'is-dragging', className)} data-testid={testId}>
      <div className="sheet-backdrop" aria-hidden="true" onClick={() => dismissRef.current()} />
      <div ref={panelRef} className="sheet-panel" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} style={panelStyle}>
        <div className="sheet-grab" aria-hidden="true" {...dragHandlers}>
          <span className="sheet-handle" />
        </div>
        <header className="sheet-header" {...dragHandlers}>
          <h2 id={titleId} className="sheet-title">
            {title}
            {subtitle ? <span className="sheet-subtitle">{subtitle}</span> : null}
          </h2>
          <button type="button" className="icon-btn" aria-label={closeLabel} onClick={() => dismissRef.current()}>
            <Icon name="close" />
          </button>
        </header>
        <div className="sheet-body">{children}</div>
        {footer ? <div className="sheet-footer">{footer}</div> : null}
      </div>
    </div>
  );
}

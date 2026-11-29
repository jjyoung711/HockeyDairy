import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { cx } from '../ui/cx';
import { prefersReducedMotion } from '../../hooks/useMediaQuery';
import './inputs.css';

/**
 * 범용 원통형 선택기.
 * - 손가락: 브라우저 기본 관성 스크롤 + 스냅 (가운데 줄이 선택값)
 * - 마우스: 휠 한 칸에 한 단계, 끌기, 항목 클릭
 * - 키보드: ↑↓(1), PageUp/PageDown(5), Home/End
 * 스크롤 위치·끌기 같은 일시적 상태는 이 컴포넌트 안에서만 관리하고, 값이 멈추면 onChange로 알린다.
 */

export interface WheelOption {
  value: number;
  label: string;
}

export interface WheelPickerProps {
  options: readonly WheelOption[];
  value: number;
  onChange: (value: number) => void;
  ariaLabel: string;
  unit?: string;
  itemHeight?: number;
  visibleCount?: number;
  autoFocus?: boolean;
  className?: string;
}

const SETTLE_DELAY = 110;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function WheelPicker({ options, value, onChange, ariaLabel, unit, itemHeight = 40, visibleCount = 5, autoFocus, className }: WheelPickerProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const unitRef = useRef(unit);
  unitRef.current = unit;

  const emittedRef = useRef(value);
  const selectedIndexRef = useRef(-1);
  const targetIndexRef = useRef<number | null>(null);
  const settleTimer = useRef(0);
  const frameRef = useRef(0);
  const dragRef = useRef<{ pointerId: number; startY: number; startTop: number; moved: boolean } | null>(null);
  const wheelRemainder = useRef(0);
  const ignoreClickUntil = useRef(0);
  const pad = ((visibleCount - 1) / 2) * itemHeight;

  const indexOfValue = (target: number) => {
    const index = optionsRef.current.findIndex((option) => option.value === target);
    return index >= 0 ? index : 0;
  };

  const lastIndex = () => Math.max(0, optionsRef.current.length - 1);

  const paint = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const position = viewport.scrollTop / itemHeight;
    const items = itemRefs.current;
    const from = Math.max(0, Math.floor(position) - 4);
    const to = Math.min(items.length - 1, Math.ceil(position) + 4);
    for (let index = from; index <= to; index += 1) {
      const element = items[index];
      if (!element) continue;
      const offset = index - position;
      const distance = Math.min(Math.abs(offset), 3);
      element.style.transform = `rotateX(${(-offset * 22).toFixed(2)}deg) scale(${(1 - distance * 0.06).toFixed(3)})`;
      element.style.opacity = Math.max(0.2, 1 - distance * 0.32).toFixed(2);
    }
    const selected = clamp(Math.round(position), 0, items.length - 1);
    if (selected !== selectedIndexRef.current) {
      items[selectedIndexRef.current]?.classList.remove('is-selected');
      items[selected]?.classList.add('is-selected');
      selectedIndexRef.current = selected;
      const option = optionsRef.current[selected];
      if (option) {
        viewport.setAttribute('aria-valuenow', String(option.value));
        viewport.setAttribute('aria-valuetext', `${option.label}${unitRef.current ?? ''}`);
      }
    }
  }, [itemHeight]);

  const settle = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport || dragRef.current) return;
    const index = clamp(Math.round(viewport.scrollTop / itemHeight), 0, lastIndex());
    const top = index * itemHeight;
    if (Math.abs(viewport.scrollTop - top) > 1) {
      viewport.scrollTo({ top, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      return;
    }
    targetIndexRef.current = null;
    const option = optionsRef.current[index];
    if (option && option.value !== emittedRef.current) {
      emittedRef.current = option.value;
      onChangeRef.current(option.value);
    }
  }, [itemHeight]);

  const scheduleSettle = useCallback(() => {
    window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => {
      settleTimer.current = 0;
      settle();
    }, SETTLE_DELAY);
  }, [settle]);

  const lastScrollTop = useRef(0);

  const onScroll = useCallback(() => {
    if (viewportRef.current) lastScrollTop.current = viewportRef.current.scrollTop;
    if (!frameRef.current) {
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = 0;
        paint();
      });
    }
    scheduleSettle();
  }, [paint, scheduleSettle]);

  /** 목표 값을 바로 확정한다. (키보드·마우스 휠·클릭은 굴러가는 애니메이션을 기다리지 않음) */
  const commitIndex = useCallback((index: number) => {
    const option = optionsRef.current[clamp(index, 0, lastIndex())];
    if (option && option.value !== emittedRef.current) {
      emittedRef.current = option.value;
      onChangeRef.current(option.value);
    }
  }, []);

  const scrollToIndex = useCallback(
    (index: number, commit = false) => {
      const viewport = viewportRef.current;
      if (!viewport) return;
      const target = clamp(index, 0, lastIndex());
      targetIndexRef.current = target;
      if (commit) commitIndex(target);
      const top = target * itemHeight;
      if (Math.abs(viewport.scrollTop - top) < 1) {
        paint();
        scheduleSettle();
        return;
      }
      const smooth = !prefersReducedMotion();
      viewport.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' });
      if (!smooth) paint();
      scheduleSettle();
    },
    [itemHeight, paint, scheduleSettle, commitIndex],
  );

  const step = useCallback(
    (delta: number) => {
      const viewport = viewportRef.current;
      if (!viewport) return;
      const base = targetIndexRef.current ?? clamp(Math.round(viewport.scrollTop / itemHeight), 0, lastIndex());
      scrollToIndex(base + delta, true);
    },
    [itemHeight, scrollToIndex],
  );

  // 처음 열릴 때 현재 값 위치로 바로 이동
  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return undefined;
    viewport.scrollTop = indexOfValue(emittedRef.current) * itemHeight;
    lastScrollTop.current = viewport.scrollTop;
    paint();
    if (autoFocus) viewport.focus({ preventScroll: true });
    return () => {
      // 손가락으로 굴리는 도중에 닫혀도(완료 버튼 등) 가운데 값을 놓치지 않는다.
      if (settleTimer.current) {
        window.clearTimeout(settleTimer.current);
        settleTimer.current = 0;
        commitIndex(targetIndexRef.current ?? Math.round(lastScrollTop.current / itemHeight));
      }
      cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
    };
    // 최초 1회
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 바깥에서 값이 바뀌면(빠른 선택 등) 그 위치로 굴린다.
  useEffect(() => {
    if (value === emittedRef.current) return;
    emittedRef.current = value;
    if (dragRef.current) return;
    scrollToIndex(indexOfValue(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, scrollToIndex]);

  // 마우스 휠: 한 칸에 한 단계 (페이지 스크롤로 넘어가지 않게 passive: false)
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return undefined;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaMode === 2 ? event.deltaY * itemHeight * 3 : event.deltaY;
      if (Math.abs(delta) >= 50) {
        wheelRemainder.current = 0;
        step(Math.sign(delta));
        return;
      }
      wheelRemainder.current += delta;
      const steps = Math.trunc(wheelRemainder.current / 28);
      if (steps !== 0) {
        wheelRemainder.current -= steps * 28;
        step(steps);
      }
    };
    viewport.addEventListener('wheel', onWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', onWheel);
  }, [itemHeight, step]);

  const indexAtPointer = (clientY: number) => {
    const viewport = viewportRef.current;
    if (!viewport) return 0;
    const rect = viewport.getBoundingClientRect();
    return Math.floor((clientY - rect.top + viewport.scrollTop - pad) / itemHeight);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // spinbutton 관례: 위 화살표 = 값 증가
    const deltas: Record<string, number> = { ArrowUp: 1, ArrowDown: -1, PageUp: 5, PageDown: -5 };
    if (event.key === 'Home') {
      event.preventDefault();
      scrollToIndex(0, true);
    } else if (event.key === 'End') {
      event.preventDefault();
      scrollToIndex(lastIndex(), true);
    } else if (event.key in deltas) {
      event.preventDefault();
      step(deltas[event.key] ?? 0);
    }
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const viewport = viewportRef.current;
    if (!viewport) return;
    event.preventDefault();
    viewport.focus({ preventScroll: true });
    dragRef.current = { pointerId: event.pointerId, startY: event.clientY, startTop: viewport.scrollTop, moved: false };
    viewport.setPointerCapture(event.pointerId);
    viewport.classList.add('is-dragging');
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const viewport = viewportRef.current;
    if (!drag || !viewport || drag.pointerId !== event.pointerId) return;
    const distance = event.clientY - drag.startY;
    if (Math.abs(distance) > 4) drag.moved = true;
    viewport.scrollTop = drag.startTop - distance;
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const viewport = viewportRef.current;
    if (!drag || !viewport || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    viewport.classList.remove('is-dragging');
    try {
      viewport.releasePointerCapture(event.pointerId);
    } catch {
      /* 이미 해제됨 */
    }
    ignoreClickUntil.current = Date.now() + 350;
    scrollToIndex(drag.moved ? Math.round(viewport.scrollTop / itemHeight) : indexAtPointer(event.clientY), true);
  };

  // 손가락으로 항목을 톡 누르면 그 값으로 이동
  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    if (Date.now() < ignoreClickUntil.current) return;
    scrollToIndex(indexAtPointer(event.clientY), true);
  };

  const style = { '--wheel-item': `${itemHeight}px`, '--wheel-pad': `${pad}px`, height: itemHeight * visibleCount } as CSSProperties;
  const first = options[0];
  const last = options[options.length - 1];
  const current = options[indexOfValue(value)];

  return (
    <div className={cx('wheel', unit && 'wheel--unit', className)} style={style}>
      <div className="wheel-band" aria-hidden="true" />
      <div
        ref={viewportRef}
        className="wheel-viewport"
        role="spinbutton"
        tabIndex={0}
        aria-label={ariaLabel}
        aria-valuemin={first?.value}
        aria-valuemax={last?.value}
        aria-valuenow={current?.value}
        aria-valuetext={current ? `${current.label}${unit ?? ''}` : undefined}
        onScroll={onScroll}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClick={onClick}
      >
        <div className="wheel-pad" aria-hidden="true" />
        {options.map((option, index) => (
          <div
            key={option.value}
            ref={(element) => {
              itemRefs.current[index] = element;
            }}
            className="wheel-item"
            aria-hidden="true"
          >
            {option.label}
          </div>
        ))}
        <div className="wheel-pad" aria-hidden="true" />
      </div>
      {unit ? (
        <span className="wheel-unit" aria-hidden="true">
          {unit}
        </span>
      ) : null}
    </div>
  );
}

export function numberOptions(min: number, max: number): WheelOption[] {
  const result: WheelOption[] = [];
  for (let value = min; value <= max; value += 1) result.push({ value, label: String(value) });
  return result;
}

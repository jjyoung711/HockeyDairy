import { useEffect, useRef, type RefObject } from 'react';

/** 달력 위에서 좌우로 밀면 다음·이전 달로 이동 (세로 스크롤은 그대로) */
export function useHorizontalSwipe(target: RefObject<HTMLElement | null>, handlers: { onSwipeLeft: () => void; onSwipeRight: () => void }) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    const element = target.current;
    if (!element) return undefined;
    let start: { x: number; y: number; time: number } | null = null;
    const onStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      start = event.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY, time: Date.now() } : null;
    };
    const onEnd = (event: TouchEvent) => {
      const touch = event.changedTouches[0];
      if (!start || !touch) return;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      const quick = Date.now() - start.time < 700;
      start = null;
      if (!quick || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
      if (dx < 0) handlersRef.current.onSwipeLeft();
      else handlersRef.current.onSwipeRight();
    };
    element.addEventListener('touchstart', onStart, { passive: true });
    element.addEventListener('touchend', onEnd, { passive: true });
    return () => {
      element.removeEventListener('touchstart', onStart);
      element.removeEventListener('touchend', onEnd);
    };
  }, [target]);
}

import { useLayoutEffect, useRef } from 'react';

/** 시트·확인창이 겹칠 때 Esc와 포커스 가두기를 맨 위 레이어만 처리하도록 순서를 관리한다. */
const stack: number[] = [];
let sequence = 0;

/**
 * 시트·확인창이 열려 있는 동안 뒤의 앱 화면(#root)을 inert·aria-hidden으로 만든다.
 * 화면 낭독기·키보드·터치가 가려진 화면의 버튼(예: 달력 아래 통계의 팀 선택)에 닿지 않는다.
 * 시트·확인창은 body에 portal로 그리므로 영향을 받지 않는다.
 */
function syncBackgroundInert(): void {
  const root = document.getElementById('root');
  if (!root) return;
  if (stack.length > 0) {
    root.setAttribute('inert', '');
    root.setAttribute('aria-hidden', 'true');
  } else {
    root.removeAttribute('inert');
    root.removeAttribute('aria-hidden');
  }
}

export function useOverlayLayer() {
  const idRef = useRef(0);
  useLayoutEffect(() => {
    sequence += 1;
    const id = sequence;
    idRef.current = id;
    stack.push(id);
    // 같은 커밋 안에서 처리해 목록 → 편집 전환 때도 뒤 화면이 잠깐이라도 드러나지 않는다.
    // (inert를 걸어도 현재 포커스는 바로 바뀌지 않으므로 시트가 이전 포커스 위치를 그대로 기억한다.)
    syncBackgroundInert();
    return () => {
      const index = stack.lastIndexOf(id);
      if (index >= 0) stack.splice(index, 1);
      // 닫힐 때는 바로 풀어서, 시트가 이전 포커스 위치로 돌려놓을 수 있게 한다.
      syncBackgroundInert();
    };
  }, []);
  return () => stack[stack.length - 1] === idRef.current;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Tab 키가 레이어 밖으로 나가지 않게 한다. */
export function trapTabKey(event: KeyboardEvent, container: HTMLElement | null): void {
  if (!container) return;
  const items = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (element) => element.getClientRects().length > 0,
  );
  const active = document.activeElement;
  if (items.length === 0) {
    event.preventDefault();
    container.focus();
    return;
  }
  const first = items[0] as HTMLElement;
  const last = items[items.length - 1] as HTMLElement;
  if (!container.contains(active)) {
    event.preventDefault();
    first.focus();
  } else if (event.shiftKey && (active === first || active === container)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

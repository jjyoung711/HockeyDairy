import { useCallback, useEffect, useRef } from 'react';
import { useBlocker, useLocation, type BlockerFunction } from 'react-router';

/**
 * 미저장 변경 사항이 있을 때 앱 안의 이동(뒤로가기 포함)을 막고 확인을 받는다.
 * 확인 UI는 사용하는 쪽에서 isBlocked를 보고 띄운다. (라우팅 계층은 UI를 import하지 않음)
 * - keepEditing: 현재 URL과 입력 초안 유지
 * - discardAndLeave: 막았던 이동을 이어서 완료
 * - allowNextNavigation: 저장 성공·폐기 확인 후 직접 이동할 때 한 번 통과
 */
export function useUnsavedChangesGuard(isDirty: boolean) {
  const dirtyRef = useRef(isDirty);
  dirtyRef.current = isDirty;
  const bypassRef = useRef(false);
  const location = useLocation();

  useEffect(() => {
    bypassRef.current = false;
  }, [location.key]);

  const shouldBlock = useCallback<BlockerFunction>(({ currentLocation, nextLocation }) => {
    if (bypassRef.current || !dirtyRef.current) return false;
    return currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search;
  }, []);

  const blocker = useBlocker(shouldBlock);

  // 탭을 닫거나 새로고침할 때도 경고
  useEffect(() => {
    if (!isDirty) return undefined;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const keepEditing = useCallback(() => {
    if (blocker.state === 'blocked') blocker.reset();
  }, [blocker]);

  const discardAndLeave = useCallback(() => {
    if (blocker.state === 'blocked') {
      bypassRef.current = true;
      blocker.proceed();
    }
  }, [blocker]);

  const allowNextNavigation = useCallback(() => {
    bypassRef.current = true;
  }, []);

  return {
    isBlocked: blocker.state === 'blocked',
    keepEditing,
    discardAndLeave,
    allowNextNavigation,
  };
}

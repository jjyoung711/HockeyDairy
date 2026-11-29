import { useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import type { InternalHref } from './navigationTypes';
import { pathnameOf } from './internalHref';
import { expectBackNavigation, getNavigationLedger, getSessionId, isHistoryLengthConsistent } from './useNavigationLedger';

/**
 * 화면 왼쪽 위 '뒤로' 버튼용.
 * 원장에서 바로 앞 항목이 상위 페이지로 확인되면 이력을 되돌려 이전 상태(월·필터)를 그대로 복원하고,
 * 확인되지 않으면 상위 페이지로 replace한다. 어떤 경우에도 앱 밖으로 나가지 않는다.
 */
export function useNavigateUp() {
  const navigate = useNavigate();
  const location = useLocation();
  const locationRef = useRef(location);
  locationRef.current = location;

  return useCallback(
    (parentHref: InternalHref) => {
      const ledger = getNavigationLedger();
      const current = ledger?.entries[ledger.currentIndex];
      const previous = ledger && ledger.currentIndex > 0 ? ledger.entries[ledger.currentIndex - 1] : undefined;
      const verified =
        isHistoryLengthConsistent() &&
        !!ledger &&
        ledger.sessionId === getSessionId() &&
        !!current &&
        !!previous &&
        current.locationKey === locationRef.current.key &&
        current.previousEntryId === previous.entryId &&
        pathnameOf(previous.href) === pathnameOf(parentHref);
      if (verified && previous) {
        expectBackNavigation({ entryId: previous.entryId, locationKey: previous.locationKey, href: previous.href });
        navigate(-1);
      } else {
        navigate(parentHref, { replace: true });
      }
    },
    [navigate],
  );
}

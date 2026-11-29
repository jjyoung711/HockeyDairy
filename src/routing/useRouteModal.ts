import { useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { createId } from '../utils/id';
import type { EntryReference, HockeyLocationState, InternalHref, ModalClosePlan, ModalOwner } from './navigationTypes';
import { hrefFromLocation } from './internalHref';
import { resolveModalClose } from './resolveModalClose';
import { expectBackNavigation, getNavigationLedger, getSessionId, isHistoryLengthConsistent } from './useNavigationLedger';

/**
 * 모달 열기·닫기와 안전한 복귀.
 * - 열기: push + history state에 검증 가능한 복귀 후보 기록
 * - 닫기: resolveModalClose가 확인한 경우에만 한 단계 뒤로, 아니면 기본 목적지로 replace
 */
export function useRouteModal(owner: ModalOwner) {
  const navigate = useNavigate();
  const location = useLocation();
  const locationRef = useRef(location);
  locationRef.current = location;

  const open = useCallback(
    (href: InternalHref) => {
      const current = locationRef.current;
      const ledger = getNavigationLedger();
      const tracked = ledger?.entries[ledger.currentIndex];
      const previous: EntryReference = {
        entryId: tracked && tracked.locationKey === current.key ? tracked.entryId : `untracked-${current.key}`,
        locationKey: current.key,
        href: hrefFromLocation(current),
      };
      const state: HockeyLocationState = {
        hockeyNavigation: {
          version: 1,
          kind: 'modal-push',
          sessionId: getSessionId(),
          modalEntryId: createId(),
          modalHref: href,
          owner,
          previous,
        },
      };
      navigate(href, { state });
    },
    [navigate, owner],
  );

  /** 닫기 방식을 미리 계산한다. (삭제 직전에 복귀 목적지를 확보할 때 사용) */
  const planClose = useCallback((fallbackHref: InternalHref): ModalClosePlan => {
    const current = locationRef.current;
    if (!isHistoryLengthConsistent()) {
      return { action: 'replace', href: fallbackHref, reason: 'previous-entry-unverified' };
    }
    return resolveModalClose({
      locationState: current.state,
      currentLocation: { key: current.key, href: hrefFromLocation(current) },
      ledger: getNavigationLedger(),
      fallbackHref,
    });
  }, []);

  const executePlan = useCallback(
    (plan: ModalClosePlan) => {
      if (plan.action === 'back') {
        expectBackNavigation(plan.expectedPrevious);
        navigate(plan.delta);
      } else {
        navigate(plan.href, { replace: true });
      }
    },
    [navigate],
  );

  const close = useCallback((fallbackHref: InternalHref) => executePlan(planClose(fallbackHref)), [executePlan, planClose]);

  return { open, close, planClose, executePlan };
}

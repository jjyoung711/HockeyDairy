import { useLayoutEffect } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router';
import { createId } from '../utils/id';
import type { AppSessionId, EntryReference, NavigationLedger } from './navigationTypes';
import { hrefFromLocation } from './internalHref';
import { loadLedger, loadOrCreateSessionId, recordNavigation, saveLedger, type LedgerNavigationType } from './navigationLedger';
import { parseModalReturnCandidate, readCandidateField } from './resolveModalClose';

/**
 * 이동이 확정될 때마다 원장에 기록하는 추적기와, 다른 훅이 쓰는 현재 원장 접근 함수.
 * 원장은 탭 단위(sessionStorage)로 보관해 새로고침 뒤에도 같은 판단을 할 수 있다.
 */

let runtimeLedger: NavigationLedger | null = null;
let sessionId: AppSessionId | null = null;
let observedHistoryLength: number | null = null;
let pendingBack: { expected: EntryReference; expiresAt: number } | null = null;

function currentHistoryLength(): number | null {
  try {
    return typeof window === 'undefined' ? null : window.history.length;
  } catch {
    return null;
  }
}

export function getSessionId(): AppSessionId {
  if (!sessionId) sessionId = loadOrCreateSessionId(createId);
  return sessionId;
}

export function getNavigationLedger(): NavigationLedger | null {
  return runtimeLedger;
}

/**
 * 앱이 마지막으로 본 history.length와 지금 값이 같은지.
 * 다르면 앱이 모르는 이력(예: 바깥 페이지의 이동)이 끼어든 것이므로 뒤로가기를 쓰지 않는다.
 */
export function isHistoryLengthConsistent(): boolean {
  const length = currentHistoryLength();
  return observedHistoryLength === null || length === null || observedHistoryLength === length;
}

/** 뒤로가기 직후 도착 위치가 예상과 다르면 예상 위치로 바로잡는다. */
export function expectBackNavigation(expected: EntryReference): void {
  pendingBack = { expected, expiresAt: Date.now() + 1500 };
}

export function useNavigationLedgerTracker(): void {
  const location = useLocation();
  const navigationType = useNavigationType();
  const navigate = useNavigate();

  useLayoutEffect(() => {
    const href = hrefFromLocation(location);
    const field = readCandidateField(location.state);
    const candidate = field.present ? parseModalReturnCandidate(field.value) : null;
    const entryId = candidate && candidate.modalHref === href ? candidate.modalEntryId : undefined;

    if (runtimeLedger === null) runtimeLedger = loadLedger();
    runtimeLedger = recordNavigation(
      runtimeLedger,
      { type: String(navigationType) as LedgerNavigationType, locationKey: location.key, href, entryId },
      { sessionId: getSessionId(), createEntryId: createId },
    );
    saveLedger(runtimeLedger);
    observedHistoryLength = currentHistoryLength();

    if (pendingBack) {
      const expectation = pendingBack;
      pendingBack = null;
      const arrivedElsewhere = location.key !== expectation.expected.locationKey || href !== expectation.expected.href;
      if (String(navigationType) === 'POP' && Date.now() <= expectation.expiresAt && arrivedElsewhere) {
        navigate(expectation.expected.href, { replace: true });
      }
    }
    // location.key가 바뀔 때만 새 이동으로 본다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);
}

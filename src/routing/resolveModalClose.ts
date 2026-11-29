import type {
  EntryReference,
  ModalClosePlan,
  ModalOwner,
  ModalReturnCandidate,
  ResolveModalClose,
  ReturnFallbackReason,
} from './navigationTypes';
import { parseInternalHref } from './internalHref';

const OWNERS: ReadonlySet<string> = new Set<ModalOwner>(['calendar', 'statistics', 'settings', 'teams']);

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 200;
}

function parseEntryReference(raw: unknown): EntryReference | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const value = raw as Record<string, unknown>;
  const href = parseInternalHref(value.href);
  if (!isText(value.entryId) || !isText(value.locationKey) || !href) return null;
  return { entryId: value.entryId, locationKey: value.locationKey, href };
}

/** location.state 안의 복귀 후보를 런타임 검증한다. 형식이 하나라도 어긋나면 null. */
export function parseModalReturnCandidate(raw: unknown): ModalReturnCandidate | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const value = raw as Record<string, unknown>;
  if (value.version !== 1 || value.kind !== 'modal-push') return null;
  if (!isText(value.sessionId) || !isText(value.modalEntryId)) return null;
  if (typeof value.owner !== 'string' || !OWNERS.has(value.owner)) return null;
  const modalHref = parseInternalHref(value.modalHref);
  const previous = parseEntryReference(value.previous);
  if (!modalHref || !previous) return null;
  return {
    version: 1,
    kind: 'modal-push',
    sessionId: value.sessionId,
    modalEntryId: value.modalEntryId,
    modalHref,
    owner: value.owner as ModalOwner,
    previous,
  };
}

export function readCandidateField(locationState: unknown): { present: boolean; value: unknown } {
  if (typeof locationState !== 'object' || locationState === null) return { present: false, value: undefined };
  if (!('hockeyNavigation' in locationState)) return { present: false, value: undefined };
  const value = (locationState as { hockeyNavigation?: unknown }).hockeyNavigation;
  return { present: value !== undefined, value };
}

/**
 * 모달 닫기 방식 결정.
 * 1) 앱이 push로 연 모달이고  2) 같은 세션이며  3) 원장의 현재 항목이 지금 위치와 같고
 * 4) 원장의 바로 앞 항목이 모달을 열기 직전 위치와 일치할 때만 한 단계 뒤로 간다.
 * 그 밖에는 모두 소유 페이지의 기본 목적지로 replace한다. (외부 페이지로 나가지 않음)
 */
export const resolveModalClose: ResolveModalClose = ({ locationState, currentLocation, ledger, fallbackHref }) => {
  const replace = (reason: ReturnFallbackReason): ModalClosePlan => ({ action: 'replace', href: fallbackHref, reason });

  const field = readCandidateField(locationState);
  if (!field.present) return replace('direct-entry');

  const candidate = parseModalReturnCandidate(field.value);
  if (!candidate) return replace('invalid-state');

  if (!ledger || ledger.sessionId !== candidate.sessionId) return replace('session-mismatch');

  const current = ledger.entries[ledger.currentIndex];
  if (
    !current ||
    current.sessionId !== candidate.sessionId ||
    current.locationKey !== currentLocation.key ||
    current.href !== currentLocation.href ||
    current.entryId !== candidate.modalEntryId ||
    candidate.modalHref !== currentLocation.href
  ) {
    return replace('current-entry-mismatch');
  }

  const previous = ledger.currentIndex > 0 ? ledger.entries[ledger.currentIndex - 1] : undefined;
  if (
    !previous ||
    previous.sessionId !== candidate.sessionId ||
    current.previousEntryId !== previous.entryId ||
    previous.entryId !== candidate.previous.entryId ||
    previous.locationKey !== candidate.previous.locationKey ||
    previous.href !== candidate.previous.href
  ) {
    return replace('previous-entry-unverified');
  }

  return {
    action: 'back',
    delta: -1,
    expectedPrevious: { entryId: previous.entryId, locationKey: previous.locationKey, href: previous.href },
  };
};

import type {
  AppSessionId,
  InternalHref,
  NavigationEntryId,
  NavigationLedger,
  RouterLocationKey,
  TrackedNavigationEntry,
} from './navigationTypes';
import { parseInternalHref } from './internalHref';

/**
 * 앱이 직접 관찰한 이동만 기록하는 이력 원장(순수 함수).
 * 브라우저 이력 전체를 알 수 없으므로, 원장에 확인된 직전 항목이 있을 때만 뒤로가기를 허용한다.
 */

export type LedgerNavigationType = 'PUSH' | 'REPLACE' | 'POP';

export interface LedgerNavigationEvent {
  type: LedgerNavigationType;
  locationKey: RouterLocationKey;
  href: InternalHref;
  /** 모달 push 상태에 들어 있던 ID (있으면 그대로 사용) */
  entryId?: NavigationEntryId;
}

export interface LedgerContext {
  sessionId: AppSessionId;
  createEntryId: () => NavigationEntryId;
}

export const MAX_LEDGER_ENTRIES = 60;
const LEDGER_STORAGE_KEY = 'hockey-journal:navigation-ledger:v1';
const SESSION_STORAGE_KEY = 'hockey-journal:session-id';

export function createLedger(sessionId: AppSessionId, first: { entryId: NavigationEntryId; locationKey: RouterLocationKey; href: InternalHref }): NavigationLedger {
  return {
    version: 1,
    sessionId,
    entries: [{ ...first, sessionId, previousEntryId: null }],
    currentIndex: 0,
  };
}

export function recordNavigation(ledger: NavigationLedger | null, event: LedgerNavigationEvent, context: LedgerContext): NavigationLedger {
  const fresh = () =>
    createLedger(context.sessionId, {
      entryId: event.entryId ?? context.createEntryId(),
      locationKey: event.locationKey,
      href: event.href,
    });

  if (!ledger || ledger.sessionId !== context.sessionId) return fresh();
  const current = ledger.entries[ledger.currentIndex];

  // 같은 이동을 두 번 기록하지 않는다 (StrictMode·재렌더 대비)
  if (current && current.locationKey === event.locationKey && current.href === event.href) return ledger;

  if (event.type === 'PUSH') {
    const kept = ledger.entries.slice(0, ledger.currentIndex + 1);
    const entry: TrackedNavigationEntry = {
      entryId: event.entryId ?? context.createEntryId(),
      locationKey: event.locationKey,
      href: event.href,
      sessionId: context.sessionId,
      previousEntryId: current?.entryId ?? null,
    };
    let entries = [...kept, entry];
    let currentIndex = entries.length - 1;
    if (entries.length > MAX_LEDGER_ENTRIES) {
      const drop = entries.length - MAX_LEDGER_ENTRIES;
      entries = entries.slice(drop);
      currentIndex -= drop;
    }
    return { ...ledger, entries, currentIndex };
  }

  if (event.type === 'REPLACE') {
    if (!current) return fresh();
    const entries = [...ledger.entries];
    entries[ledger.currentIndex] = {
      entryId: event.entryId ?? context.createEntryId(),
      locationKey: event.locationKey,
      href: event.href,
      sessionId: context.sessionId,
      previousEntryId: current.previousEntryId,
    };
    return { ...ledger, entries };
  }

  // POP: 원장에 있는 항목이면 위치만 옮기고, 모르는 항목이면 새로 시작한다.
  const index = ledger.entries.findIndex((entry) => entry.locationKey === event.locationKey && entry.href === event.href);
  if (index >= 0) return { ...ledger, currentIndex: index };
  return fresh();
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 200;
}

/** sessionStorage에서 읽은 값도 그대로 믿지 않고 검사한다. */
export function parseLedger(raw: unknown): NavigationLedger | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const value = raw as Record<string, unknown>;
  if (value.version !== 1 || !isText(value.sessionId) || !Array.isArray(value.entries)) return null;
  if (typeof value.currentIndex !== 'number' || !Number.isInteger(value.currentIndex)) return null;
  if (value.entries.length === 0 || value.entries.length > MAX_LEDGER_ENTRIES) return null;
  if (value.currentIndex < 0 || value.currentIndex >= value.entries.length) return null;
  const entries: TrackedNavigationEntry[] = [];
  for (const item of value.entries) {
    if (typeof item !== 'object' || item === null) return null;
    const entry = item as Record<string, unknown>;
    const href = parseInternalHref(entry.href);
    if (!isText(entry.entryId) || !isText(entry.locationKey) || !href || entry.sessionId !== value.sessionId) return null;
    if (entry.previousEntryId !== null && !isText(entry.previousEntryId)) return null;
    entries.push({
      entryId: entry.entryId,
      locationKey: entry.locationKey,
      href,
      sessionId: value.sessionId,
      previousEntryId: (entry.previousEntryId as string | null) ?? null,
    });
  }
  return { version: 1, sessionId: value.sessionId, entries, currentIndex: value.currentIndex };
}

function sessionStore(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export function loadLedger(): NavigationLedger | null {
  try {
    const raw = sessionStore()?.getItem(LEDGER_STORAGE_KEY);
    return raw ? parseLedger(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveLedger(ledger: NavigationLedger): void {
  try {
    sessionStore()?.setItem(LEDGER_STORAGE_KEY, JSON.stringify(ledger));
  } catch {
    /* 저장하지 못하면 새로고침 후에는 replace 복귀를 쓴다 */
  }
}

/** 탭 단위 세션 ID (새로고침해도 유지, 새 탭이면 새 ID) */
export function loadOrCreateSessionId(createId: () => string): AppSessionId {
  const store = sessionStore();
  try {
    const existing = store?.getItem(SESSION_STORAGE_KEY);
    if (existing && isText(existing)) return existing;
  } catch {
    /* 아래에서 새로 만든다 */
  }
  const id = createId();
  try {
    store?.setItem(SESSION_STORAGE_KEY, id);
  } catch {
    /* 메모리에서만 유지 */
  }
  return id;
}

import { describe, expect, it } from 'vitest';
import type { HockeyLocationState, InternalHref, NavigationLedger } from './navigationTypes';
import { createLedger, recordNavigation } from './navigationLedger';
import { resolveModalClose } from './resolveModalClose';

const href = (value: string) => value as InternalHref;
const calendar = href('/calendar?month=2026-11');
const day = href('/calendar?month=2026-11&panel=day&date=2026-11-27');
const fallback = calendar;
let counter = 0;
const context = { sessionId: 'session-1', createEntryId: () => `entry-${(counter += 1)}` };

function openedInApp(): { ledger: NavigationLedger; state: HockeyLocationState } {
  let ledger = createLedger('session-1', { entryId: 'entry-cal', locationKey: 'key-cal', href: calendar });
  ledger = recordNavigation(ledger, { type: 'PUSH', locationKey: 'key-day', href: day, entryId: 'entry-day' }, context);
  const state: HockeyLocationState = {
    hockeyNavigation: {
      version: 1,
      kind: 'modal-push',
      sessionId: 'session-1',
      modalEntryId: 'entry-day',
      modalHref: day,
      owner: 'calendar',
      previous: { entryId: 'entry-cal', locationKey: 'key-cal', href: calendar },
    },
  };
  return { ledger, state };
}

describe('resolveModalClose', () => {
  it('앱 안에서 push로 연 모달이고 직전 이력이 확인되면 한 단계 뒤로', () => {
    const { ledger, state } = openedInApp();
    const plan = resolveModalClose({ locationState: state, currentLocation: { key: 'key-day', href: day }, ledger, fallbackHref: fallback });
    expect(plan).toEqual({ action: 'back', delta: -1, expectedPrevious: { entryId: 'entry-cal', locationKey: 'key-cal', href: calendar } });
  });

  it('직접 링크로 열었으면 기본 목적지로 replace', () => {
    const plan = resolveModalClose({ locationState: null, currentLocation: { key: 'k', href: day }, ledger: null, fallbackHref: fallback });
    expect(plan).toEqual({ action: 'replace', href: fallback, reason: 'direct-entry' });
  });

  it('상태 형식이 이상하면 invalid-state', () => {
    const plan = resolveModalClose({ locationState: { hockeyNavigation: { version: 2 } }, currentLocation: { key: 'k', href: day }, ledger: null, fallbackHref: fallback });
    expect(plan).toMatchObject({ action: 'replace', reason: 'invalid-state' });
  });

  it('외부 주소가 들어 있으면 거부한다', () => {
    const { ledger, state } = openedInApp();
    const tampered = { hockeyNavigation: { ...state.hockeyNavigation, previous: { entryId: 'entry-cal', locationKey: 'key-cal', href: 'https://evil.example' } } };
    const plan = resolveModalClose({ locationState: tampered, currentLocation: { key: 'key-day', href: day }, ledger, fallbackHref: fallback });
    expect(plan).toMatchObject({ action: 'replace', reason: 'invalid-state' });
  });

  it('다른 세션의 상태면 session-mismatch', () => {
    const { ledger, state } = openedInApp();
    const other = { ...ledger, sessionId: 'session-2' };
    const plan = resolveModalClose({ locationState: state, currentLocation: { key: 'key-day', href: day }, ledger: other, fallbackHref: fallback });
    expect(plan).toMatchObject({ action: 'replace', reason: 'session-mismatch' });
  });

  it('현재 위치가 원장과 다르면 current-entry-mismatch', () => {
    const { ledger, state } = openedInApp();
    const plan = resolveModalClose({ locationState: state, currentLocation: { key: 'other-key', href: day }, ledger, fallbackHref: fallback });
    expect(plan).toMatchObject({ action: 'replace', reason: 'current-entry-mismatch' });
  });

  it('직전 항목을 확인할 수 없으면 previous-entry-unverified', () => {
    const { state } = openedInApp();
    // 새로고침 후 원장이 모달 항목만 알고 있는 경우
    const ledger = createLedger('session-1', { entryId: 'entry-day', locationKey: 'key-day', href: day });
    const plan = resolveModalClose({ locationState: state, currentLocation: { key: 'key-day', href: day }, ledger, fallbackHref: fallback });
    expect(plan).toMatchObject({ action: 'replace', reason: 'previous-entry-unverified' });
  });
});

describe('navigationLedger', () => {
  it('같은 이동을 두 번 기록하지 않고, 뒤로 간 뒤 push하면 앞쪽 이력을 버린다', () => {
    const { ledger } = openedInApp();
    expect(recordNavigation(ledger, { type: 'PUSH', locationKey: 'key-day', href: day }, context)).toBe(ledger);
    const back = recordNavigation(ledger, { type: 'POP', locationKey: 'key-cal', href: calendar }, context);
    expect(back.currentIndex).toBe(0);
    const pushed = recordNavigation(back, { type: 'PUSH', locationKey: 'key-new', href: href('/settings') }, context);
    expect(pushed.entries.map((entry) => entry.locationKey)).toEqual(['key-cal', 'key-new']);
    const unknown = recordNavigation(pushed, { type: 'POP', locationKey: 'key-unknown', href: calendar }, context);
    expect(unknown.entries).toHaveLength(1);
  });
});

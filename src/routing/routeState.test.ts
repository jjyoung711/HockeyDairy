import { describe, expect, it } from 'vitest';
import { parseCalendarSearch, parseLegacyStatisticsSearch, sanitizeReturnTo } from './routeState';
import { routeBuilders } from './routeBuilders';

const today = '2026-11-27';

describe('달력 URL', () => {
  it('month가 없으면 현재 월로 보충한다', () => {
    const { state, issues } = parseCalendarSearch('', today);
    expect(state).toEqual({ month: '2026-11', modal: { panel: 'none' } });
    expect(issues).toEqual([]);
    expect(routeBuilders.calendar(state)).toBe('/calendar?month=2026-11');
  });

  it('날짜 목록·새 기록·기존 기록 URL을 정규 순서로 만든다', () => {
    expect(routeBuilders.calendarDay('2026-11', '2026-11-27')).toBe('/calendar?month=2026-11&panel=day&date=2026-11-27');
    expect(routeBuilders.calendarNewRecord('2026-11', '2026-11-27')).toBe('/calendar?month=2026-11&panel=record&date=2026-11-27&recordId=new');
    expect(routeBuilders.calendarRecord('2026-11', 'abc-123')).toBe('/calendar?month=2026-11&panel=record&recordId=abc-123');
  });

  it('존재하지 않는 날짜·월, 알 수 없는 panel은 정리한다', () => {
    expect(parseCalendarSearch('?month=2026-13', today)).toMatchObject({ state: { month: '2026-11' }, issues: ['invalid-month'] });
    expect(parseCalendarSearch('?month=2026-11&panel=day&date=2026-02-30', today)).toMatchObject({
      state: { modal: { panel: 'none' } },
      issues: ['invalid-date'],
    });
    expect(parseCalendarSearch('?month=2026-11&panel=record&recordId=new', today).issues).toEqual(['invalid-date']);
    expect(parseCalendarSearch('?month=2026-11&panel=chat', today)).toMatchObject({ state: { modal: { panel: 'none' } }, issues: ['unknown-panel'] });
  });

  it('날짜 목록의 월이 날짜와 맞지 않으면 날짜의 월로 맞춘다', () => {
    const { state } = parseCalendarSearch('?month=2026-10&panel=day&date=2026-11-27', today);
    expect(state.month).toBe('2026-11');
  });

  it('기존 기록 편집은 date에 의존하지 않고 배경 월을 유지한다', () => {
    const { state } = parseCalendarSearch('?month=2026-09&panel=record&recordId=abc&date=2026-11-27', today);
    expect(state).toEqual({ month: '2026-09', modal: { panel: 'record', recordId: 'abc' } });
    expect(routeBuilders.calendar(state)).toBe('/calendar?month=2026-09&panel=record&recordId=abc');
  });
});

describe('예전 통계 URL', () => {
  it('연도와 열려 있던 기록만 읽고, 잘못된 값은 올해·없음으로 둔다', () => {
    expect(parseLegacyStatisticsSearch('?year=2025&matchTeam=team-a&matchKind=match&panel=record&recordId=r1', 2026)).toEqual({ year: 2025, recordId: 'r1' });
    expect(parseLegacyStatisticsSearch('?year=abcd&panel=record&recordId=new', 2026)).toEqual({ year: 2026, recordId: null });
    expect(parseLegacyStatisticsSearch('', 2026)).toEqual({ year: 2026, recordId: null });
  });
});

describe('returnTo', () => {
  it('앱 내부의 허용된 경로만 인정한다', () => {
    expect(sanitizeReturnTo('/statistics?year=2026')).toBe('/statistics?year=2026');
    expect(sanitizeReturnTo('/calendar?month=2026-11&panel=record&recordId=abc')).toBe('/calendar?month=2026-11&panel=record&recordId=abc');
    expect(sanitizeReturnTo('https://evil.example/calendar')).toBeNull();
    expect(sanitizeReturnTo('//evil.example/calendar')).toBeNull();
    expect(sanitizeReturnTo('/\\evil.example')).toBeNull();
    expect(sanitizeReturnTo('/onboarding/name')).toBeNull();
    expect(sanitizeReturnTo('/')).toBeNull();
    expect(sanitizeReturnTo('/admin')).toBeNull();
    expect(sanitizeReturnTo('javascript:alert(1)')).toBeNull();
  });
});

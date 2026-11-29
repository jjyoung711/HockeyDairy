import { describe, expect, it } from 'vitest';
import { buildMonthGrid, WEEKDAY_HEADERS } from './calendarDates';

describe('buildMonthGrid', () => {
  it('요일은 일요일부터 시작한다', () => {
    expect(WEEKDAY_HEADERS.map((item) => item.label).join('')).toBe('일월화수목금토');
  });

  it('2026년 11월 1일이 첫 주 일요일 칸에 온다', () => {
    const weeks = buildMonthGrid('2026-11', '2026-11-27');
    const first = weeks[0]?.[0];
    expect(first).toMatchObject({ kind: 'day', date: '2026-11-01', weekday: 0 });
    expect(weeks).toHaveLength(5);
    const today = weeks.flat().find((cell) => cell.kind === 'day' && cell.isToday);
    expect(today).toMatchObject({ date: '2026-11-27', weekday: 5 });
  });

  it('2026년 10월은 목요일에 시작하고 앞 칸은 비운다', () => {
    const weeks = buildMonthGrid('2026-10', '2026-11-27');
    const firstWeek = weeks[0] ?? [];
    expect(firstWeek.slice(0, 4).every((cell) => cell.kind === 'blank')).toBe(true);
    expect(firstWeek[4]).toMatchObject({ kind: 'day', date: '2026-10-01' });
    expect(weeks.every((week) => week.length === 7)).toBe(true);
  });

  it('윤년 2월도 정확하다', () => {
    const days = buildMonthGrid('2028-02', '2028-02-01').flat().filter((cell) => cell.kind === 'day');
    expect(days).toHaveLength(29);
  });
});

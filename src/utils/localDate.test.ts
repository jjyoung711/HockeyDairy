import { describe, expect, it } from 'vitest';
import { daysInMonth, formatDateLong, parseDateKey, parseMonthKey, shiftMonth, todayDateKey, weekdayOf } from './localDate';
import { formatHoursMinutes, formatMinutesWithHours } from './formatDuration';

describe('localDate', () => {
  it('존재하지 않는 날짜와 월을 거부한다', () => {
    expect(parseDateKey('2026-02-29')).toBeNull();
    expect(parseDateKey('2028-02-29')).toEqual({ year: 2028, month: 2, day: 29 });
    expect(parseDateKey('2026-13-01')).toBeNull();
    expect(parseDateKey('2026-11-31')).toBeNull();
    expect(parseDateKey('26-11-01')).toBeNull();
    expect(parseMonthKey('2026-00')).toBeNull();
    expect(parseMonthKey('2026-11')).toEqual({ year: 2026, month: 11 });
  });

  it('2026년 11월 1일은 일요일이다', () => {
    expect(weekdayOf({ year: 2026, month: 11, day: 1 })).toBe(0);
    expect(formatDateLong('2026-11-27')).toBe('2026년 11월 27일 금요일');
    expect(daysInMonth(2026, 11)).toBe(30);
  });

  it('UTC가 아니라 기기의 현지 날짜를 쓴다', () => {
    // 현지 시각 2026-11-27 00:30 → toISOString()이면 시간대에 따라 전날이 될 수 있다.
    const lateNight = new Date(2026, 10, 27, 0, 30);
    expect(todayDateKey(lateNight)).toBe('2026-11-27');
    const evening = new Date(2026, 10, 27, 23, 50);
    expect(todayDateKey(evening)).toBe('2026-11-27');
  });

  it('월 이동은 연도를 넘어간다', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });

  it('정수 분을 시간·분으로 표시한다', () => {
    expect(formatHoursMinutes(90)).toBe('1시간 30분');
    expect(formatHoursMinutes(120)).toBe('2시간');
    expect(formatHoursMinutes(45)).toBe('45분');
    expect(formatMinutesWithHours(125)).toBe('125분 · 2시간 5분');
    expect(formatMinutesWithHours(59)).toBe('59분');
  });
});

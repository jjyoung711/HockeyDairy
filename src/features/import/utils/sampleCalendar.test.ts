import { expect, it } from 'vitest';
import type { Team } from '../../../domain/types';
import { calendarToLines } from './calendarImport';
import { SAMPLE_COUNTS, sampleCalendarText } from './sampleCalendar';

it('테스트용 가짜 일정 100개: 하키 45개, 확인할 일정 25개, 빠지는 일정 30개', () => {
  const teams = [{ id: 'bp', name: '블랙핑크', color: '#ee7fac', icon: 'heart', defaultMinutes: 90, active: true, createdAt: '' } as Team];
  const result = calendarToLines([{ name: 'sample', text: sampleCalendarText() }], { teams, today: '2026-12-01' });
  expect(SAMPLE_COUNTS).toEqual({ hockey: 45, doubtful: 25, others: 30 });
  expect([result.picked, result.doubtful, result.ignored]).toEqual([45, 25, 30]);
});

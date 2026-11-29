import { WEEKDAY_LABELS, daysInMonth, parseMonthKey, toDateKey, weekdayOf, type LocalDateKey, type YearMonthKey } from '../../../utils/localDate';

/** 일요일부터 시작하는 달력 칸 계산. React·저장소와 무관한 순수 함수. */

export interface CalendarDay {
  kind: 'day';
  date: LocalDateKey;
  day: number;
  /** 0 = 일요일 */
  weekday: number;
  isToday: boolean;
}

export interface CalendarBlank {
  kind: 'blank';
  key: string;
}

export type CalendarCell = CalendarDay | CalendarBlank;

export interface WeekdayHeader {
  label: string;
  tone: 'sun' | 'sat' | 'weekday';
}

export const WEEKDAY_HEADERS: readonly WeekdayHeader[] = WEEKDAY_LABELS.map((label, index) => ({
  label,
  tone: index === 0 ? 'sun' : index === 6 ? 'sat' : 'weekday',
}));

/** 주 단위(7칸) 배열. 이번 달이 아닌 칸은 빈칸으로 채운다. */
export function buildMonthGrid(month: YearMonthKey, today: LocalDateKey): CalendarCell[][] {
  const parts = parseMonthKey(month);
  if (!parts) return [];
  const firstWeekday = weekdayOf({ year: parts.year, month: parts.month, day: 1 });
  const total = daysInMonth(parts.year, parts.month);
  const cells: CalendarCell[] = [];
  for (let index = 0; index < firstWeekday; index += 1) cells.push({ kind: 'blank', key: `lead-${index}` });
  for (let day = 1; day <= total; day += 1) {
    const date = toDateKey({ year: parts.year, month: parts.month, day });
    cells.push({ kind: 'day', date, day, weekday: (firstWeekday + day - 1) % 7, isToday: date === today });
  }
  let trailing = 0;
  while (cells.length % 7 !== 0) {
    cells.push({ kind: 'blank', key: `trail-${trailing}` });
    trailing += 1;
  }
  const weeks: CalendarCell[][] = [];
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7));
  return weeks;
}

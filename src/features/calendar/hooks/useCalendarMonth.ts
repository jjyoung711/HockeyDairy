import { useCallback, useMemo } from 'react';
import { currentMonthKey, formatMonthLabel, shiftMonth, type YearMonthKey } from '../../../utils/localDate';

/**
 * 보고 있는 월과 월 이동. 월 값 자체는 URL(month)이 기준이며,
 * 이 훅은 이동 동작을 만들어 onMonthChange(replace 이동)로 넘긴다.
 */
export function useCalendarMonth({ month, onMonthChange }: { month: YearMonthKey; onMonthChange: (month: YearMonthKey) => void }) {
  const current = currentMonthKey();
  const goPrev = useCallback(() => onMonthChange(shiftMonth(month, -1)), [month, onMonthChange]);
  const goNext = useCallback(() => onMonthChange(shiftMonth(month, 1)), [month, onMonthChange]);
  const goCurrent = useCallback(() => onMonthChange(current), [current, onMonthChange]);
  return useMemo(
    () => ({ month, label: formatMonthLabel(month), isCurrentMonth: month === current, goPrev, goNext, goCurrent }),
    [month, current, goPrev, goNext, goCurrent],
  );
}

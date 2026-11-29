import { forwardRef } from 'react';
import { cx } from '../../../components/ui/cx';
import type { LocalDateKey } from '../../../utils/localDate';
import { WEEKDAY_HEADERS, type CalendarCell } from '../utils/calendarDates';
import type { CalendarChip } from '../utils/calendarChips';
import { CalendarDayCell } from './CalendarDayCell';
import '../calendar.css';

interface CalendarGridProps {
  weeks: readonly CalendarCell[][];
  chipsByDate: ReadonlyMap<LocalDateKey, CalendarChip[]>;
  maxVisible: number;
  onSelectDate: (date: LocalDateKey) => void;
}

const NO_CHIPS: CalendarChip[] = [];

/** 요일 행과 날짜 칸 배치. 날짜별 기록은 상위에서 묶어서 받는다. */
export const CalendarGrid = forwardRef<HTMLDivElement, CalendarGridProps>(function CalendarGrid({ weeks, chipsByDate, maxVisible, onSelectDate }, ref) {
  return (
    <div className="cal" ref={ref} data-testid="calendar-grid">
      <div className="cal-weekdays" aria-hidden="true">
        {WEEKDAY_HEADERS.map((weekday) => (
          <span key={weekday.label} className={cx('cal-weekday', weekday.tone === 'sun' && 'is-sun', weekday.tone === 'sat' && 'is-sat')}>
            {weekday.label}
          </span>
        ))}
      </div>
      {weeks.map((week, index) => (
        <div className="cal-week" key={index}>
          {week.map((cell) =>
            cell.kind === 'blank' ? (
              <span key={cell.key} className="cal-blank" aria-hidden="true" />
            ) : (
              <CalendarDayCell key={cell.date} day={cell} chips={chipsByDate.get(cell.date) ?? NO_CHIPS} maxVisible={maxVisible} onSelect={onSelectDate} />
            ),
          )}
        </div>
      ))}
    </div>
  );
});

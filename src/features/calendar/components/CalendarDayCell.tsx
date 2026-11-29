import type { CSSProperties } from 'react';
import { Icon } from '../../../components/ui/Icon';
import { TeamIcon } from '../../../components/ui/TeamIcon';
import { cx } from '../../../components/ui/cx';
import { MATCH_RESULT_LABELS } from '../../../domain/matchResult';
import { tintColor } from '../../../domain/teamColors';
import { formatDateWithWeekday } from '../../../utils/localDate';
import type { CalendarDay } from '../utils/calendarDates';
import type { CalendarChip } from '../utils/calendarChips';
import '../calendar.css';

interface CalendarDayCellProps {
  day: CalendarDay;
  chips: readonly CalendarChip[];
  maxVisible: number;
  onSelect: (date: string) => void;
  /** 칩(팀 아이콘)을 누르면 팀 이름을 잠깐 보여준다 */
}

/**
 * 날짜 하나: 숫자·오늘 표시·기록 칩·클릭만 담당한다. (저장소 접근·계산 없음)
 * 칩은 팀 이름 없이 팀 아이콘 + 시간(경기는 빨간 박스 + 승·무·패). 칩을 누르면 팀 이름이 뜨고,
 * 칩 밖(날짜·빈 곳)을 누르면 그날 기록 목록이 열린다. 칸 버튼의 접근성 이름에는 팀 이름까지 모두 들어 있다.
 */
export function CalendarDayCell({ day, chips, maxVisible, onSelect }: CalendarDayCellProps) {
  const visible = chips.length > maxVisible ? chips.slice(0, maxVisible) : chips;
  const hiddenCount = chips.length - visible.length;
  const label = [
    formatDateWithWeekday(day.date),
    day.isToday ? '오늘' : null,
    chips.length > 0 ? `기록 ${chips.length}개: ${chips.map((chip) => chip.description).join(', ')}` : '기록 없음',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div className={cx('cal-cell', day.weekday === 0 && 'is-sun', day.weekday === 6 && 'is-sat', day.isToday && 'is-today')} data-date={day.date}>
      <button type="button" className="cal-cell-hit" aria-label={label} aria-current={day.isToday ? 'date' : undefined} onClick={() => onSelect(day.date)} />
      <span className="cal-date-row" aria-hidden="true">
        <span className="cal-date">{day.day}</span>
        {hiddenCount > 0 ? <span className="cal-more">+{hiddenCount}</span> : null}
      </span>
      {chips.length === 0 ? (
        // 빈 칸마다 연필을 두면 달력이 어수선해진다: 오늘 칸에만 '여기 적어요' 표시
        day.isToday ? <Icon name="pencil" size={14} className="cal-pencil" /> : null
      ) : (
        <span className="cal-chips">
          {visible.map((chip) => (
            <span
              key={chip.recordId}
              className={cx('cal-chip', `cal-chip--${chip.kind}`)}
              style={{ '--team-tint': tintColor(chip.teamColor, 0.14) } as CSSProperties}
              aria-hidden="true"
              data-team-name={chip.teamName}
            >
              <TeamIcon icon={chip.teamIcon} color={chip.teamColor} size={chip.kind === 'match' ? 13 : 12} badge={chip.kind === 'match'} className="cal-chip-icon" />
              <span className="cal-chip-meta">
                {chip.result && chip.score ? (
                  <>
                    <b className={`res res--${chip.result}`}>{MATCH_RESULT_LABELS[chip.result]}</b>
                    <span className="cal-chip-score">{chip.score}</span>
                  </>
                ) : (
                  <span>
                    {chip.minutes}
                    <span className="cal-unit">분</span>
                  </span>
                )}
              </span>
            </span>
          ))}
        </span>
      )}
    </div>
  );
}

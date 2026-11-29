import { Icon } from '../../../components/ui/Icon';
import '../calendar.css';

interface MonthNavigationProps {
  label: string;
  isCurrentMonth: boolean;
  onPrev: () => void;
  onNext: () => void;
  onCurrent: () => void;
}

export function MonthNavigation({ label, isCurrentMonth, onPrev, onNext, onCurrent }: MonthNavigationProps) {
  return (
    <div className="month-nav">
      <button type="button" className="icon-btn" aria-label="이전 달" onClick={onPrev}>
        <Icon name="chevron-left" />
      </button>
      <h2 className="month-label" aria-live="polite" data-testid="month-label">
        {label}
      </h2>
      <button type="button" className="icon-btn" aria-label="다음 달" onClick={onNext}>
        <Icon name="chevron-right" />
      </button>
      {/* 다른 달을 볼 때만 '오늘'로 돌아오는 단추가 보인다 */}
      <button type="button" className="month-today" onClick={onCurrent} hidden={isCurrentMonth}>
        오늘
      </button>
    </div>
  );
}

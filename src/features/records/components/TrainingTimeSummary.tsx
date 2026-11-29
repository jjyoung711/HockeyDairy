import { Icon } from '../../../components/ui/Icon';
import { cx } from '../../../components/ui/cx';
import type { TrainingAllocation } from '../../../domain/trainingTime';
import '../records.css';

/** 총 시간·세부 합계·미분류(또는 초과) 시간을 실시간으로 보여준다. */
export function TrainingTimeSummary({ allocation }: { allocation: TrainingAllocation }) {
  const { totalMinutes, allocatedMinutes, unclassifiedMinutes, overMinutes } = allocation;
  const over = overMinutes > 0;
  const filled = totalMinutes > 0 ? Math.min(100, (allocatedMinutes / totalMinutes) * 100) : allocatedMinutes > 0 ? 100 : 0;
  return (
    <div className={cx('time-summary', over && 'is-over')} role="status" aria-live="polite" data-testid="training-summary">
      <div className="time-summary-bar" aria-hidden="true">
        <span className="time-summary-fill" style={{ width: `${filled}%` }} />
      </div>
      <dl className="time-summary-list">
        <div>
          <dt>총 운동 시간</dt>
          <dd data-testid="summary-total">{totalMinutes}분</dd>
        </div>
        <div>
          <dt>세부 훈련 합계</dt>
          <dd data-testid="summary-allocated">{allocatedMinutes}분</dd>
        </div>
        <div>
          <dt>{over ? '초과 시간' : '미분류 시간'}</dt>
          <dd data-testid={over ? 'summary-over' : 'summary-unclassified'}>{over ? overMinutes : unclassifiedMinutes}분</dd>
        </div>
      </dl>
      {over ? (
        <p className="time-summary-message">
          <Icon name="alert" size={16} />
          <span>세부 훈련 합계가 총 운동 시간보다 {overMinutes}분 많아요. 항목별 시간을 줄여주세요.</span>
        </p>
      ) : null}
    </div>
  );
}

import { formatHoursMinutes } from '../../../utils/formatDuration';
import type { LifetimeResult } from '../utils/aggregateStatistics';
import '../statistics.css';

function periodText(years: number, months: number): string {
  if (years === 0 && months === 0) return '1개월 미만';
  return [years > 0 ? `${years}년` : '', months > 0 ? `${months}개월` : ''].filter(Boolean).join(' ');
}

/** 지금까지 전체: 하키 몇 년 몇 개월째 · 총 몇 회 · 몇 시간 (연도별 통계 위) */
export function LifetimeStats({ lifetime }: { lifetime: LifetimeResult }) {
  if (!lifetime.firstDate) return null;
  return (
    <section className="lifetime" aria-labelledby="lifetime-title" data-testid="lifetime-stats">
      <h2 className="lifetime-title" id="lifetime-title">
        지금까지
      </h2>
      <p className="lifetime-period" data-testid="lifetime-period">
        하키 <b>{periodText(lifetime.years, lifetime.months)}</b>
        <small>
          {lifetime.firstDate.split('-').map(Number).join('.')}부터
        </small>
      </p>
      <dl className="lifetime-grid">
        <div>
          <dt>총 횟수</dt>
          <dd data-testid="lifetime-count">{lifetime.recordCount.toLocaleString('ko-KR')}회</dd>
        </div>
        <div>
          <dt>총 시간</dt>
          <dd data-testid="lifetime-time">{formatHoursMinutes(lifetime.totalMinutes)}</dd>
        </div>
        <div>
          <dt>훈련</dt>
          <dd>
            {lifetime.trainingCount.toLocaleString('ko-KR')}회 <small>{formatHoursMinutes(lifetime.trainingMinutes)}</small>
          </dd>
        </div>
        <div>
          <dt>경기</dt>
          <dd>
            {lifetime.gameCount.toLocaleString('ko-KR')}회 <small>{formatHoursMinutes(lifetime.gameMinutes)}</small>
          </dd>
        </div>
        <div>
          <dt>나의 골</dt>
          <dd data-testid="lifetime-goals">{lifetime.goals.toLocaleString('ko-KR')}골</dd>
        </div>
        <div>
          <dt>나의 페널티</dt>
          <dd data-testid="lifetime-penalties">{lifetime.penalties.toLocaleString('ko-KR')}개</dd>
        </div>
      </dl>
    </section>
  );
}

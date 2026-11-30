import type { CSSProperties } from 'react';
import { SegmentedBar } from '../../../components/ui/SegmentedBar';
import { formatHoursMinutes } from '../../../utils/formatDuration';
import type { OverviewResult } from '../utils/aggregateStatistics';
import '../statistics.css';

const TRAINING_COLOR = '#2370cd';
const MATCH_COLOR = '#cf2e2e';

/** 한 해의 총 하키 시간과 훈련·경기 비중 (받은 집계 결과를 표시만) */
export function OverviewStats({ overview }: { overview: OverviewResult }) {
  const hasTime = overview.totalMinutes > 0;
  return (
    <section className="report-block report-block--wide" aria-label="전체 운동 기록" data-testid="overview-stats">
      <p className="report-overline">총 하키 시간</p>
      <p className="report-hero">{formatHoursMinutes(overview.totalMinutes)}</p>
      <p className="report-hero-meta">
        <span>
          <b>{overview.activeDays}일</b> 운동
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <b>{overview.recordCount}회</b> 기록
        </span>
      </p>
      {hasTime ? (
        <>
          <SegmentedBar
            className="report-split"
            ariaLabel="훈련·경기 비중"
            parts={[
              { id: 'training', label: '훈련', value: overview.trainingMinutes, color: TRAINING_COLOR, valueLabel: formatHoursMinutes(overview.trainingMinutes) },
              { id: 'match', label: '경기', value: overview.gameMinutes, color: MATCH_COLOR, valueLabel: formatHoursMinutes(overview.gameMinutes) },
            ]}
          />
          <dl className="split-legend">
            <div style={{ '--key': TRAINING_COLOR } as CSSProperties}>
              <dt>훈련</dt>
              <dd>
                {formatHoursMinutes(overview.trainingMinutes)} <small>{overview.trainingCount}회</small>
              </dd>
            </div>
            <div style={{ '--key': MATCH_COLOR } as CSSProperties}>
              <dt>경기</dt>
              <dd>
                {formatHoursMinutes(overview.gameMinutes)} <small>{overview.recordCount - overview.trainingCount}회</small>
              </dd>
            </div>
          </dl>
        </>
      ) : (
        <p className="report-empty">아직 이 해의 기록이 없어요</p>
      )}
    </section>
  );
}

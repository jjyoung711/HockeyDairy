import { SegmentedBar } from '../../../components/ui/SegmentedBar';
import { formatPercent, type ResultCounts } from '../utils/aggregateStatistics';
import '../statistics.css';

export const RESULT_COLORS = { win: '#13294b', draw: '#b0b8c1', loss: '#cf2e2e' } as const;

/** 승·무·패 비율 막대 (무승부를 가운데에 둔다) */
export function ResultBar({ counts, label }: { counts: ResultCounts; label: string }) {
  if (counts.scored === 0) return null;
  return (
    <SegmentedBar
      variant="thin"
      ariaLabel={label}
      parts={[
        { id: 'win', label: '승', value: counts.wins, color: RESULT_COLORS.win, valueLabel: `${counts.wins}경기` },
        { id: 'draw', label: '무', value: counts.draws, color: RESULT_COLORS.draw, valueLabel: `${counts.draws}경기` },
        { id: 'loss', label: '패', value: counts.losses, color: RESULT_COLORS.loss, valueLabel: `${counts.losses}경기` },
      ]}
    />
  );
}

/** 경기 수·승무패와 비율 */
export function MatchOverview({ counts }: { counts: ResultCounts }) {
  if (counts.games === 0) {
    return (
      <div className="match-summary" data-testid="match-overview">
        <p className="report-empty">아직 경기 기록이 없어요</p>
      </div>
    );
  }
  return (
    <div className="match-summary" data-testid="match-overview">
      <div className="match-record">
        <p className="match-record-main">
          <span>
            <b data-testid="wins-count">{counts.wins}</b>승
          </span>
          <span>
            <b data-testid="draws-count">{counts.draws}</b>무
          </span>
          <span>
            <b data-testid="losses-count">{counts.losses}</b>패
          </span>
        </p>
        <p className="match-record-games">
          <b data-testid="games-count">{counts.games}</b>경기
          {counts.games > counts.scored ? (
            <small className="match-noscore" data-testid="noscore-count">
              점수 없음 {counts.games - counts.scored}
            </small>
          ) : null}
        </p>
      </div>
      <ResultBar counts={counts} label="승·무·패 비율" />
      <dl className="match-rates">
        <div>
          <dt>승률</dt>
          <dd data-testid="win-rate">{formatPercent(counts.winRate)}</dd>
        </div>
        <div>
          <dt>무승부율</dt>
          <dd data-testid="draw-rate">{formatPercent(counts.drawRate)}</dd>
        </div>
        <div>
          <dt>패율</dt>
          <dd data-testid="loss-rate">{formatPercent(counts.lossRate)}</dd>
        </div>
      </dl>
    </div>
  );
}

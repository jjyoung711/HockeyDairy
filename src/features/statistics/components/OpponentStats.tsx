import { formatPercent, type OpponentRow } from '../utils/aggregateStatistics';
import { ResultBar } from './MatchOverview';
import '../statistics.css';

/** 상대 팀별 성적 (선택한 내 팀 필터가 적용된 결과) */
export function OpponentStats({ rows }: { rows: readonly OpponentRow[] }) {
  if (rows.length === 0) return null;
  return (
    <section className="report-sub" aria-labelledby="opponent-stats-title" data-testid="opponent-stats">
      <h4 className="sub-title" id="opponent-stats-title">
        상대 팀별
      </h4>
      <ul className="opponent-list">
        {rows.map((row) => (
          <li key={row.key} className="opponent-row" data-opponent={row.name}>
            <span className="opponent-name">{row.name}</span>
            <span className="opponent-rate">승률 {formatPercent(row.winRate)}</span>
            <span className="opponent-record">
              {row.games}경기{row.scored > 0 ? ` · ${row.wins}승 ${row.draws}무 ${row.losses}패` : ''}
            </span>
            <ResultBar counts={row} label={`${row.name} 상대 승·무·패`} />
          </li>
        ))}
      </ul>
    </section>
  );
}

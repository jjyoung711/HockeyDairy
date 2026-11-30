import { Icon } from '../../../components/ui/Icon';
import { SegmentedBar, percentText } from '../../../components/ui/SegmentedBar';
import { TeamIcon } from '../../../components/ui/TeamIcon';
import { formatHoursMinutes } from '../../../utils/formatDuration';
import type { TeamTimeRow } from '../utils/aggregateStatistics';
import '../statistics.css';

/** 팀별 하키 시간: 비중 막대 + 팀마다 시간·횟수·훈련/경기 (그해 기록이 있는 팀만) */
export function TeamTimeStats({ rows: allRows }: { rows: readonly TeamTimeRow[] }) {
  const rows = allRows.filter((row) => row.totalMinutes > 0);
  const total = rows.reduce((sum, row) => sum + row.totalMinutes, 0);
  return (
    <section className="report-block" aria-labelledby="team-stats-title" data-testid="team-stats">
      <div className="block-head">
        <h3 className="block-title" id="team-stats-title">
          팀별
        </h3>
      </div>
      {rows.length === 0 || total === 0 ? (
        <p className="report-empty">팀 기록이 없어요</p>
      ) : (
        <>
          {rows.length > 1 ? (
            <SegmentedBar
              ariaLabel="팀별 비중"
              parts={rows.map((row) => ({ id: row.teamId, label: row.name, value: row.totalMinutes, color: row.color, valueLabel: formatHoursMinutes(row.totalMinutes) }))}
            />
          ) : null}
          <ul className="team-stat-list">
            {rows.map((row) => (
              <li key={row.teamId} className="team-stat">
                <span className="team-stat-name">
                  <TeamIcon icon={row.icon} color={row.color} size={16} />
                  <span className="team-stat-label">{row.name}</span>
                  {!row.active ? <Icon name="eye-off" size={14} className="team-hidden-icon" aria-label="숨긴 팀" aria-hidden={false} role="img" /> : null}
                </span>
                <span className="team-stat-value">
                  {formatHoursMinutes(row.totalMinutes)}
                  <small>{percentText(row.totalMinutes / total)}</small>
                </span>
                <span className="team-stat-sub">
                  {row.recordCount}회 · 훈련 {row.trainingCount}회 {formatHoursMinutes(row.trainingMinutes)} · 경기 {row.gameCount}회 {formatHoursMinutes(row.gameMinutes)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

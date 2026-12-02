import { useState } from 'react';
import { Icon } from '../../../components/ui/Icon';
import { TeamIcon } from '../../../components/ui/TeamIcon';
import { formatDateShort } from '../../../utils/localDate';
import { MatchResultBadge } from '../../records/components/MatchResultBadge';
import type { MatchHistoryRow } from '../utils/aggregateStatistics';
import '../statistics.css';

interface MatchHistoryListProps {
  rows: readonly MatchHistoryRow[];
  onSelect: (recordId: string) => void;
}

/** 경기 기록 목록. 날짜순(최신/오래된 순)으로 보고, 누르면 원본 기록을 연다. */
export function MatchHistoryList({ rows, onSelect }: MatchHistoryListProps) {
  const [newestFirst, setNewestFirst] = useState(true);
  if (rows.length === 0) return null;
  const ordered = newestFirst ? rows : [...rows].reverse();

  return (
    <section className="report-sub" aria-labelledby="history-title" data-testid="match-history">
      <div className="sub-head">
        <h4 className="sub-title" id="history-title">
          경기 기록
        </h4>
        {rows.length > 1 ? (
          <button type="button" className="text-btn" onClick={() => setNewestFirst((value) => !value)}>
            <Icon name="sort" size={16} />
            {newestFirst ? '최신순' : '오래된순'}
          </button>
        ) : null}
      </div>
      <ul className="history-list">
        {ordered.map((row) => (
          <li key={row.recordId}>
            <button
              type="button"
              className="history-item"
              onClick={() => onSelect(row.recordId)}
              data-record-id={row.recordId}
            >
              <span className="history-date">{formatDateShort(row.date)}</span>
              <span className="history-main">
                <span className="history-versus">
                  <TeamIcon icon={row.teamIcon} color={row.teamColor} size={14} />
                  {row.teamName} <em>vs</em> {row.opponentName}
                </span>
                {row.myGoals || row.myPenalties ? (
                  <span className="history-personal">{[row.myGoals ? `골 ${row.myGoals}` : '', row.myPenalties ? `페널티 ${row.myPenalties}` : ''].filter(Boolean).join(' · ')}</span>
                ) : null}
              </span>
              <span className="history-score">
                {row.result ? (
                  <>
                    {row.myScore}:{row.opponentScore}
                    <MatchResultBadge result={row.result} />
                  </>
                ) : (
                  <span className="history-noscore">점수 없음</span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

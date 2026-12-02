import type { CSSProperties } from 'react';
import type { HockeyRecord, Team } from '../../../domain/types';
import { getMatchResultOrNull } from '../../../domain/matchResult';
import { TRAINING_SKILLS } from '../../../domain/trainingSkills';
import { getTrainingAllocation } from '../../../domain/trainingTime';
import { formatHoursMinutes } from '../../../utils/formatDuration';
import { MatchResultBadge } from './MatchResultBadge';
import { Icon } from '../../../components/ui/Icon';
import { TeamIcon } from '../../../components/ui/TeamIcon';
import '../records.css';

interface RecordSummaryCardProps {
  record: HockeyRecord;
  team: Team | undefined;
  onSelect: () => void;
}

/** 항목만 체크한 기록은 항목 이름만, 시간을 적은 기록은 시간과 미분류까지 */
function trainingSummary(record: Extract<HockeyRecord, { kind: 'training' }>): string {
  const timed = Object.values(record.skillMinutes).some((minutes) => (minutes ?? 0) > 0);
  const parts = TRAINING_SKILLS.filter((skill) => skill.id in record.skillMinutes).map((skill) => {
    const minutes = record.skillMinutes[skill.id] ?? 0;
    return timed && minutes > 0 ? `${skill.label} ${minutes}분` : skill.label;
  });
  if (timed) {
    const { unclassifiedMinutes } = getTrainingAllocation(record.totalMinutes, record.skillMinutes);
    if (unclassifiedMinutes > 0) parts.push(`미분류 ${unclassifiedMinutes}분`);
  }
  return parts.join(' · ');
}

/** 기록 한 건 요약 (훈련·경기에 맞게) */
export function RecordSummaryCard({ record, team, onSelect }: RecordSummaryCardProps) {
  const teamName = team?.name ?? '알 수 없는 팀';
  const style = { '--team': team?.color ?? 'var(--c-ink-4)' } as CSSProperties;
  return (
    <button type="button" className="record-card" style={style} onClick={onSelect} data-record-id={record.id}>
      <span className="record-card-top">
        <span className="record-card-team">
          {team ? <TeamIcon icon={team.icon} color={team.color} size={16} /> : null}
          <span className="record-card-team-name">{teamName}</span>
          {team && !team.active ? <Icon name="eye-off" size={15} className="record-card-hidden" aria-label="숨긴 팀" aria-hidden={false} role="img" /> : null}
        </span>
        <span className="record-card-time">{formatHoursMinutes(record.totalMinutes)}</span>
      </span>
      {/* 종류 글자 대신: 경기는 승·무·패 배지와 점수, 훈련은 한 항목 */}
      {record.kind === 'training' ? (
        trainingSummary(record) ? <span className="record-card-detail">{trainingSummary(record)}</span> : null
      ) : (
        <span className="record-card-versus">
          {(() => {
            const result = getMatchResultOrNull(record.myScore, record.opponentScore);
            return result ? (
              <>
                <MatchResultBadge result={result} />
                <b className="record-card-score">
                  {record.myScore} : {record.opponentScore}
                </b>
              </>
            ) : (
              <span className="kind-badge kind-badge--match">경기</span>
            );
          })()}
          <span className="record-card-opponent">{record.opponentName}</span>
          {record.myGoals || record.myPenalties ? (
            <span className="record-card-personal" data-testid="record-personal">
              {[record.myGoals ? `골 ${record.myGoals}` : '', record.myPenalties ? `페널티 ${record.myPenalties}` : ''].filter(Boolean).join(' · ')}
            </span>
          ) : null}
        </span>
      )}
      {record.memo ? <span className="record-card-memo">{record.memo}</span> : null}
    </button>
  );
}

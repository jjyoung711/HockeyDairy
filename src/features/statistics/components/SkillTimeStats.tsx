import { useState } from 'react';
import { percentText } from '../../../components/ui/SegmentedBar';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { cx } from '../../../components/ui/cx';
import { formatHoursMinutes } from '../../../utils/formatDuration';
import type { SkillTimeRow } from '../utils/aggregateStatistics';
import '../statistics.css';

type SkillView = 'sessions' | 'time';

const VIEW_OPTIONS = [
  { value: 'sessions' as const, label: '횟수' },
  { value: 'time' as const, label: '시간' },
];

interface SkillTimeStatsProps {
  rows: readonly SkillTimeRow[];
  /** 그해 훈련 수 ('횟수' 비율의 기준) */
  trainingCount: number;
}

interface RankItem {
  id: string;
  label: string;
  value: number;
  valueText: string;
  share: number;
  muted: boolean;
}

/**
 * 훈련 항목별: 많이 한 순서의 가로 막대.
 * - 횟수: 그 항목을 체크한 훈련 수 (훈련 N회 중) — 항목을 체크만 하는 기록도 모두 반영
 * - 시간: 항목에 적은 시간 (그해 훈련 시간 기준 비율), 맨 아래 회색은 미분류
 * 한 번도 체크하지 않은 항목은 이름만 따로 모아 보여준다.
 */
export function SkillTimeStats({ rows, trainingCount }: SkillTimeStatsProps) {
  const skills = rows.filter((row) => row.id !== 'unclassified');
  const unclassified = rows.find((row) => row.id === 'unclassified');
  const hasTime = skills.some((row) => row.minutes > 0);
  // 직접 고르기 전에는 데이터에 맞춘다: 시간을 적은 기록이 있으면 시간, 없으면 횟수
  const [choice, setView] = useState<SkillView | null>(null);
  const view: SkillView = choice ?? (hasTime ? 'time' : 'sessions');
  const totalTraining = rows.reduce((sum, row) => sum + row.minutes, 0);
  const untouched = skills.filter((row) => row.sessions === 0);

  const items: RankItem[] =
    view === 'sessions'
      ? skills
          .filter((row) => row.sessions > 0)
          .sort((a, b) => b.sessions - a.sessions)
          .map((row) => ({ id: row.id, label: row.label, value: row.sessions, valueText: `${row.sessions}회`, share: trainingCount > 0 ? row.sessions / trainingCount : 0, muted: false }))
      : [
          ...skills
            .filter((row) => row.minutes > 0)
            .sort((a, b) => b.minutes - a.minutes)
            .map((row) => ({ id: row.id, label: row.label, value: row.minutes, valueText: formatHoursMinutes(row.minutes), share: row.minutes / totalTraining, muted: false })),
          ...(unclassified && unclassified.minutes > 0 && hasTime
            ? [{ id: 'unclassified', label: unclassified.label, value: unclassified.minutes, valueText: formatHoursMinutes(unclassified.minutes), share: unclassified.minutes / totalTraining, muted: true }]
            : []),
        ];
  const top = Math.max(0, ...items.map((item) => item.value));
  const anyChecked = skills.some((row) => row.sessions > 0);

  return (
    <section className="report-block" aria-labelledby="skill-stats-title" data-testid="skill-stats">
      <div className="block-head">
        <h3 className="block-title" id="skill-stats-title">
          훈련 항목
        </h3>
        {anyChecked ? <SegmentedControl options={VIEW_OPTIONS} value={view} onChange={setView} ariaLabel="훈련 항목 보기" size="sm" /> : null}
      </div>
      {!anyChecked ? (
        <p className="report-empty">아직 훈련 항목을 체크한 기록이 없어요</p>
      ) : items.length === 0 ? (
        <p className="report-empty">항목별 시간을 적은 기록이 없어요. 기록할 때 '시간도 적기'를 켜면 여기에 쌓여요.</p>
      ) : (
        <>
          {view === 'sessions' ? <p className="rank-caption">훈련 {trainingCount}회 중</p> : null}
          <ul className="rank-list" aria-label={view === 'sessions' ? '훈련 항목별 횟수, 많은 순' : '훈련 항목별 시간, 많은 순'}>
            {items.map((item) => (
              <li key={item.id} className={cx('rank-row', item.muted && 'is-muted')} data-skill-stat={item.id}>
                <span className="rank-label">{item.label}</span>
                <span className="rank-value">
                  {item.valueText}
                  <small>{percentText(item.share)}</small>
                </span>
                <span className="rank-track" aria-hidden="true">
                  <span className="rank-fill" style={{ width: `${Math.max(2, (item.value / top) * 100)}%` }} />
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {untouched.length > 0 && anyChecked ? (
        <p className="rank-untouched">
          <span>안 한 항목</span>
          {untouched.map((row) => row.label).join(' · ')}
        </p>
      ) : null}
    </section>
  );
}

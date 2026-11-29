import { formatHoursMinutes } from '../../../utils/formatDuration';
import '../calendar.css';

interface MonthSummaryProps {
  recordCount: number;
  totalMinutes: number;
  wins: number;
  losses: number;
  draws: number;
}

/** 이번 달 기록 수·운동 시간·경기 성적 한 줄 요약 (값은 상위에서 계산해 전달) */
export function MonthSummary({ recordCount, totalMinutes, wins, losses, draws }: MonthSummaryProps) {
  const games = wins + losses + draws;
  return (
    <dl className="month-summary" aria-label="이번 달 요약">
      <div>
        <dt>기록</dt>
        <dd>{recordCount}회</dd>
      </div>
      <div>
        <dt>운동 시간</dt>
        <dd>{formatHoursMinutes(totalMinutes)}</dd>
      </div>
      <div>
        <dt>경기</dt>
        <dd>{games > 0 ? `${wins}승 ${draws}무 ${losses}패` : '없음'}</dd>
      </div>
    </dl>
  );
}

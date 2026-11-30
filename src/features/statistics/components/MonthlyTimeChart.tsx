import { useState, type CSSProperties } from 'react';
import { cx } from '../../../components/ui/cx';
import { formatHoursMinutes } from '../../../utils/formatDuration';
import type { MonthTimeRow } from '../utils/aggregateStatistics';
import '../statistics.css';

const TRAINING_COLOR = '#2370cd';
const MATCH_COLOR = '#cf2e2e';
const HOUR_STEPS = [1, 2, 3, 5, 10, 15, 20, 25, 50, 100];

/** 세로축 눈금: 0부터 깔끔한 시간 단위로 최대 3칸 */
export function monthAxis(maxMinutes: number): { maxHours: number; ticks: number[] } {
  const maxHours = maxMinutes / 60;
  if (maxHours <= 0) return { maxHours: 1, ticks: [0, 1] };
  const step = HOUR_STEPS.find((candidate) => maxHours / candidate <= 3) ?? Math.ceil(maxHours / 3);
  const top = Math.ceil(maxHours / step) * step;
  const ticks: number[] = [];
  for (let value = 0; value <= top; value += step) ticks.push(value);
  return { maxHours: top, ticks };
}

function describe(row: MonthTimeRow): string {
  if (row.totalMinutes === 0) return '기록 없음';
  const parts = [];
  if (row.trainingCount > 0) parts.push(`훈련 ${row.trainingCount}회 ${formatHoursMinutes(row.trainingMinutes)}`);
  if (row.gameCount > 0) parts.push(`경기 ${row.gameCount}회 ${formatHoursMinutes(row.gameMinutes)}`);
  return parts.join(' · ');
}

function initialMonth(rows: readonly MonthTimeRow[], focusMonth: number | null): number {
  if (focusMonth && rows[focusMonth - 1]) return focusMonth;
  const latest = [...rows].reverse().find((row) => row.totalMinutes > 0);
  return latest?.month ?? 12;
}

interface MonthlyTimeChartProps {
  rows: readonly MonthTimeRow[];
  /** 처음 짚어 보여줄 달 (달력에서 보고 있는 달) */
  focusMonth: number | null;
}

/**
 * 월별 하키 시간 막대그래프 (훈련·경기 쌓기). 막대를 누르거나 가리키면 위의 값 표시가 그 달로 바뀐다.
 * 값 표시는 막대를 누르지 않아도 늘 한 달치가 보이고, 각 막대의 접근성 이름에도 같은 값이 들어 있다.
 */
export function MonthlyTimeChart({ rows, focusMonth }: MonthlyTimeChartProps) {
  const [selected, setSelected] = useState(() => initialMonth(rows, focusMonth));
  const axis = monthAxis(Math.max(0, ...rows.map((row) => row.totalMinutes)));
  const current = rows[selected - 1] ?? rows[rows.length - 1];

  return (
    <section className="report-block report-block--wide" aria-labelledby="month-chart-title" data-testid="month-stats">
      <div className="block-head">
        <h3 className="block-title" id="month-chart-title">
          월별
        </h3>
        <ul className="legend" aria-label="범례">
          <li style={{ '--key': TRAINING_COLOR } as CSSProperties}>훈련</li>
          <li style={{ '--key': MATCH_COLOR } as CSSProperties}>경기</li>
        </ul>
      </div>
      {current ? (
        <p className="month-readout" aria-live="polite" data-testid="month-readout">
          <span className="month-readout-month">{current.month}월</span>
          <b>{formatHoursMinutes(current.totalMinutes)}</b>
          <span className="month-readout-count">{current.trainingCount + current.gameCount}회</span>
          <span className="month-readout-detail">{describe(current)}</span>
        </p>
      ) : null}
      <div className="month-chart">
        <div className="month-axis" aria-hidden="true">
          {axis.ticks.map((tick) => (
            <span key={tick} className="month-tick" style={{ bottom: `${(tick / axis.maxHours) * 100}%` }}>
              <span>{tick === 0 ? '0' : `${tick}시간`}</span>
            </span>
          ))}
        </div>
        <div className="month-cols" role="group" aria-label="월 선택">
          {rows.map((row) => {
            const height = (row.totalMinutes / 60 / axis.maxHours) * 100;
            return (
              <button
                key={row.month}
                type="button"
                className={cx('month-col', row.month === selected && 'is-selected')}
                aria-pressed={row.month === selected}
                aria-label={`${row.month}월 ${formatHoursMinutes(row.totalMinutes)}, ${describe(row)}`}
                onClick={() => setSelected(row.month)}
                onFocus={() => setSelected(row.month)}
                onPointerEnter={(event) => {
                  if (event.pointerType === 'mouse') setSelected(row.month);
                }}
              >
                <span className="month-plot">
                  {row.totalMinutes > 0 ? (
                    <span className="month-bar" style={{ height: `${height}%` }}>
                      {row.gameMinutes > 0 ? <span className="month-seg" style={{ flexGrow: row.gameMinutes, background: MATCH_COLOR }} /> : null}
                      {row.trainingMinutes > 0 ? <span className="month-seg" style={{ flexGrow: row.trainingMinutes, background: TRAINING_COLOR }} /> : null}
                    </span>
                  ) : null}
                </span>
                <span className="month-x">{row.month}월</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

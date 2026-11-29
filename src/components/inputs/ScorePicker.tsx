import { useMemo, useState } from 'react';
import { Button } from '../ui/Button';
import { cx } from '../ui/cx';
import { WheelPicker, numberOptions } from './WheelPicker';
import './inputs.css';

/**
 * 점수 선택기. null(미입력)과 0점을 구분한다.
 * - 미입력에서 +는 1점, −는 0점으로 정한다.
 * - 숫자를 누르면 0~max 휠이 펼쳐진다. (펼친 채 완료를 누르면 그 값으로 확정)
 */
export interface ScorePickerProps {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  max?: number;
  invalid?: boolean;
  describedBy?: string;
  id?: string;
}

export function ScorePicker({ label, value, onChange, max = 99, invalid, describedBy, id }: ScorePickerProps) {
  const [wheelOpen, setWheelOpen] = useState(false);
  const options = useMemo(() => numberOptions(0, max), [max]);
  const empty = value === null;

  return (
    <div className={cx('score-picker', invalid && 'is-invalid')} id={id}>
      <span className="score-team" title={label}>
        {label}
      </span>
      <button
        type="button"
        className={cx('score-value', empty && 'is-empty')}
        aria-label={`${label} 점수 ${empty ? '미입력' : `${value}점`}. 눌러서 숫자 휠로 선택`}
        aria-expanded={wheelOpen}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onClick={() => setWheelOpen((open) => !open)}
      >
        {empty ? '–' : value}
      </button>
      {empty ? <span className="score-hint">미입력</span> : null}
      <div className="score-steps">
        <button
          type="button"
          className="score-step"
          aria-label={`${label} 점수 1점 내리기`}
          disabled={value === 0}
          onClick={() => onChange(value === null ? 0 : Math.max(0, value - 1))}
        >
          −
        </button>
        <button
          type="button"
          className="score-step"
          aria-label={`${label} 점수 1점 올리기`}
          disabled={value !== null && value >= max}
          onClick={() => onChange(value === null ? 1 : Math.min(max, value + 1))}
        >
          +
        </button>
      </div>
      {wheelOpen ? (
        <div className="score-wheel">
          <WheelPicker options={options} value={value ?? 0} onChange={onChange} ariaLabel={`${label} 점수`} unit="점" autoFocus />
          <Button
            variant="secondary"
            size="sm"
            block
            onClick={() => {
              if (value === null) onChange(0);
              setWheelOpen(false);
            }}
          >
            완료
          </Button>
        </div>
      ) : null}
    </div>
  );
}

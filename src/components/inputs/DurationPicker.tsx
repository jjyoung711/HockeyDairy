import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Button } from '../ui/Button';
import { cx } from '../ui/cx';
import { WheelPicker, numberOptions } from './WheelPicker';
import { formatHoursMinutes, splitMinutes, toWholeMinutes } from '../../utils/formatDuration';
import './inputs.css';

/**
 * 시·분 휠을 조합한 시간 선택기. 값은 항상 정수 분으로 주고받는다.
 * 팀 기본 시간·총 운동 시간·기술별 시간에서 같은 컴포넌트를 쓴다.
 * - display 'hours-minutes': [1시간] [30분] 상자
 * - display 'minutes': 합산한 분(예: 75분)
 * 펼침 버튼과 펼친 휠 영역을 형제 요소로 돌려주므로, 부모 레이아웃(그리드 행 등)에 맞게 배치할 수 있다.
 * 모달 위에 다른 모달을 띄우지 않도록 휠은 그 자리에 펼쳐진다.
 */

export interface QuickOption {
  minutes: number;
  label?: string;
}

export interface DurationPickerProps {
  value: number;
  onChange: (minutes: number) => void;
  /** 접근성 이름 (예: '총 운동 시간', '아웃사이드 턴 시간') */
  label: string;
  display?: 'hours-minutes' | 'minutes';
  maxHours?: number;
  quickOptions?: readonly QuickOption[];
  /** 지정하면 펼침 상태를 부모가 관리 */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  disabledText?: string;
  invalid?: boolean;
  describedBy?: string;
  id?: string;
}

const MINUTE_OPTIONS = numberOptions(0, 59);

export function DurationPicker({
  value,
  onChange,
  label,
  display = 'hours-minutes',
  maxHours = 23,
  quickOptions,
  open: openProp,
  onOpenChange,
  disabled,
  disabledText = '–',
  invalid,
  describedBy,
  id,
}: DurationPickerProps) {
  const generatedId = useId();
  const panelId = `${id ?? generatedId}-panel`;
  const [openState, setOpenState] = useState(false);
  const open = (openProp ?? openState) && !disabled;
  const setOpen = (next: boolean) => {
    if (onOpenChange) onOpenChange(next);
    else setOpenState(next);
  };

  const maxMinutes = maxHours * 60 + 59;
  const total = Math.min(toWholeMinutes(value), maxMinutes);
  const { hours, minutes } = splitMinutes(total);
  const totalRef = useRef(total);
  totalRef.current = total;
  const hourOptions = useMemo(() => numberOptions(0, maxHours), [maxHours]);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) panelRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [open]);

  const triggerText = formatHoursMinutes(total);

  return (
    <>
      <button
        type="button"
        id={id}
        className={cx('dp-trigger', `dp-trigger--${display}`)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={disabled ? `${label}: 선택 안 함` : `${label}: ${triggerText}${display === 'minutes' ? ` (${total}분)` : ''}, 눌러서 변경`}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        disabled={disabled}
        onClick={() => setOpen(!open)}
      >
        {display === 'hours-minutes' ? (
          <>
            <span className="dp-box">
              <b>{hours}</b>시간
            </span>
            <span className="dp-box">
              <b>{minutes}</b>분
            </span>
          </>
        ) : (
          <span className={cx('dp-chip', total === 0 && 'is-zero')}>{disabled ? disabledText : `${total}분`}</span>
        )}
      </button>
      {open ? (
        <div ref={panelRef} className="dp-panel" id={panelId} role="group" aria-label={`${label} 선택`}>
          <div className="dp-wheels">
            <WheelPicker
              options={hourOptions}
              value={hours}
              onChange={(nextHours) => onChange(Math.min(maxMinutes, nextHours * 60 + (totalRef.current % 60)))}
              ariaLabel={`${label} 시간`}
              unit="시간"
              autoFocus
            />
            <WheelPicker
              options={MINUTE_OPTIONS}
              value={minutes}
              onChange={(nextMinutes) => onChange(Math.floor(totalRef.current / 60) * 60 + nextMinutes)}
              ariaLabel={`${label} 분`}
              unit="분"
            />
          </div>
          {quickOptions && quickOptions.length > 0 ? (
            <div className="dp-quick" role="group" aria-label="빠른 선택">
              {quickOptions.map((option) => (
                <button
                  key={`${option.label ?? ''}${option.minutes}`}
                  type="button"
                  className="chip chip--small"
                  aria-pressed={option.label ? undefined : option.minutes === total}
                  onClick={() => {
                    onChange(Math.min(maxMinutes, option.minutes));
                    setOpen(false);
                  }}
                >
                  {option.label ?? `${option.minutes}분`}
                </button>
              ))}
            </div>
          ) : null}
          <Button variant="secondary" size="sm" block onClick={() => setOpen(false)}>
            완료
          </Button>
        </div>
      ) : null}
    </>
  );
}

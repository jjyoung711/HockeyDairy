import { DurationPicker, type QuickOption } from '../../../components/inputs/DurationPicker';
import { Icon } from '../../../components/ui/Icon';
import { cx } from '../../../components/ui/cx';
import type { TrainingSkill } from '../../../domain/trainingSkills';
import '../records.css';

interface TrainingSkillRowProps {
  skill: TrainingSkill;
  checked: boolean;
  /** 꺼져 있으면 체크만 하고 시간 입력은 보이지 않는다 */
  showTime: boolean;
  minutes: number | undefined;
  open: boolean;
  /** 아직 배분하지 않은 시간 (빠른 선택 '남은 시간 채우기'에 사용) */
  remainingMinutes: number;
  onOpenChange: (open: boolean) => void;
  onToggle: (checked: boolean) => void;
  onMinutesChange: (minutes: number) => void;
}

const QUICK_MINUTES = [5, 10, 15, 30, 60];

/** 훈련 항목 하나: 눌러서 고르고, 고른 항목은 오른쪽에서 분을 정한다. 자기 항목 값만 변경 요청한다. */
export function TrainingSkillRow({ skill, checked, showTime, minutes, open, remainingMinutes, onOpenChange, onToggle, onMinutesChange }: TrainingSkillRowProps) {
  const checkboxId = `skill-${skill.id}`;
  const value = minutes ?? 0;
  const quickOptions: QuickOption[] = QUICK_MINUTES.map((amount) => ({ minutes: amount }));
  if (checked && remainingMinutes > 0) quickOptions.push({ minutes: value + remainingMinutes, label: `남은 ${remainingMinutes}분 채우기` });

  return (
    <li className={cx('skill-tile', checked && 'is-checked', showTime && checked && open && 'is-open')} data-skill={skill.id}>
      <label className="skill-check" htmlFor={checkboxId}>
        <input id={checkboxId} type="checkbox" className="skill-checkbox" checked={checked} onChange={(event) => onToggle(event.target.checked)} />
        <span className="skill-mark" aria-hidden="true">
          <Icon name={checked ? 'check' : 'plus'} size={14} strokeWidth={2.6} />
        </span>
        <span className="skill-name">{skill.label}</span>
      </label>
      {checked && showTime ? (
        <DurationPicker
          id={`skill-time-${skill.id}`}
          value={value}
          onChange={onMinutesChange}
          label={`${skill.label} 시간`}
          display="minutes"
          maxHours={12}
          quickOptions={quickOptions}
          open={open}
          onOpenChange={onOpenChange}
        />
      ) : null}
    </li>
  );
}

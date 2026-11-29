import { useState } from 'react';
import type { SkillId, SkillMinutes } from '../../../domain/types';
import { TRAINING_SKILLS } from '../../../domain/trainingSkills';
import type { TrainingAllocation } from '../../../domain/trainingTime';
import { hasSkillTimes } from '../utils/recordDraft';
import { TrainingSkillRow } from './TrainingSkillRow';
import { TrainingTimeSummary } from './TrainingTimeSummary';
import '../records.css';

interface TrainingFieldsProps {
  skillMinutes: SkillMinutes;
  /** 켜면 항목마다 시간도 나눠 적고, 끄면 한 항목을 체크만 한다 */
  skillTimes: boolean;
  allocation: TrainingAllocation;
  error?: string;
  onToggleSkill: (skillId: SkillId, checked: boolean) => void;
  onSkillTimesChange: (on: boolean) => void;
  onSkillMinutesChange: (skillId: SkillId, minutes: number) => void;
}

/** 훈련 항목 목록과 (원하면) 시간 배분. 입력값과 변경 이벤트만 처리한다. */
export function TrainingFields({ skillMinutes, skillTimes, allocation, error, onToggleSkill, onSkillTimesChange, onSkillMinutesChange }: TrainingFieldsProps) {
  // 펼쳐진 시간 선택기 (한 번에 하나)
  const [openSkill, setOpenSkill] = useState<SkillId | null>(null);
  const hiddenTimes = !skillTimes && hasSkillTimes(skillMinutes);

  return (
    <div className="field" id="record-field-skills">
      <div className="skill-head">
        <span className="field-label" id="record-skills-label">
          훈련 내용
        </span>
        <label className="skill-times-toggle">
          <span id="skill-times-label">시간도 적기</span>
          <button
            type="button"
            role="switch"
            className="switch switch--sm"
            aria-checked={skillTimes}
            aria-labelledby="skill-times-label"
            onClick={() => {
              setOpenSkill(null);
              onSkillTimesChange(!skillTimes);
            }}
          />
        </label>
      </div>
      <ul className="skill-grid" aria-labelledby="record-skills-label">
        {TRAINING_SKILLS.map((skill) => (
          <TrainingSkillRow
            key={skill.id}
            skill={skill}
            checked={skill.id in skillMinutes}
            showTime={skillTimes}
            minutes={skillMinutes[skill.id]}
            open={openSkill === skill.id}
            remainingMinutes={allocation.unclassifiedMinutes}
            onOpenChange={(open) => setOpenSkill(open ? skill.id : null)}
            onToggle={(checked) => {
              onToggleSkill(skill.id, checked);
              // 시간도 적는 경우에만, 체크하면 바로 시간 선택을 펼친다.
              if (skillTimes) setOpenSkill(checked ? skill.id : openSkill === skill.id ? null : openSkill);
            }}
            onMinutesChange={(minutes) => onSkillMinutesChange(skill.id, minutes)}
          />
        ))}
      </ul>
      {skillTimes ? <TrainingTimeSummary allocation={allocation} /> : null}
      {hiddenTimes ? <p className="field-hint">적어 둔 항목별 시간은 이대로 저장하면 빠지고 체크만 남아요.</p> : null}
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

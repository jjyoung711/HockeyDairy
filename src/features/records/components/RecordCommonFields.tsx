import type { ReactNode } from 'react';
import { DurationPicker } from '../../../components/inputs/DurationPicker';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { DATA_LIMITS } from '../../../domain/appDataSchema';
import type { RecordKind, Team } from '../../../domain/types';
import { RECORD_KIND_LABELS, RECORD_KINDS } from '../../../domain/recordKinds';
import { weekdayLabel } from '../../../utils/localDate';
import { TeamPicker } from '../../teams/components/TeamPicker';
import type { RecordDraft } from '../utils/recordDraft';
import type { RecordFieldErrors } from '../utils/recordValidation';
import '../records.css';

interface RecordCommonFieldsProps {
  draft: RecordDraft;
  teams: readonly Team[];
  errors: RecordFieldErrors;
  onDateChange: (date: string) => void;
  onTeamChange: (teamId: string) => void;
  onKindChange: (kind: RecordKind) => void;
  onTotalMinutesChange: (minutes: number) => void;
  onMemoChange: (memo: string) => void;
  /** 종류별 세부 입력 (총 운동 시간과 메모 사이에 놓인다) */
  children: ReactNode;
}

const KIND_OPTIONS = RECORD_KINDS.map((kind) => ({ value: kind, label: RECORD_KIND_LABELS[kind] }));

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p className="field-error" id={id} role="alert">
      {message}
    </p>
  );
}

/** 종류(훈련·경기) → 날짜 → 내 팀 → 시간 → (세부 항목) → 메모. 보면 아는 칸은 이름표를 숨긴다(읽기 프로그램에는 남김). */
export function RecordCommonFields({
  draft,
  teams,
  errors,
  onDateChange,
  onTeamChange,
  onKindChange,
  onTotalMinutesChange,
  onMemoChange,
  children,
}: RecordCommonFieldsProps) {
  const timeLabel = draft.kind === 'training' ? '총 운동 시간' : '경기 시간';
  return (
    <div className="record-form">
      <SegmentedControl options={KIND_OPTIONS} value={draft.kind} onChange={onKindChange} ariaLabel="기록 종류" />

      <div className="field" id="record-field-date">
        <label className="visually-hidden" htmlFor="record-date">
          날짜
        </label>
        <div className="date-row">
          <input
            id="record-date"
            type="date"
            className="input"
            value={draft.date}
            min="2000-01-01"
            max="2100-12-31"
            required
            aria-invalid={errors.date ? true : undefined}
            aria-describedby={errors.date ? 'record-date-error' : undefined}
            onChange={(event) => onDateChange(event.target.value)}
          />
          <span className="date-weekday">{weekdayLabel(draft.date)}</span>
        </div>
        <FieldError id="record-date-error" message={errors.date} />
      </div>

      <div className="field" id="record-field-team">
        <span className="visually-hidden" id="record-team-label">
          내 팀
        </span>
        {teams.length > 0 ? (
          <TeamPicker
            teams={teams}
            value={draft.teamId}
            onChange={onTeamChange}
            invalid={Boolean(errors.team)}
            labelledBy="record-team-label"
            describedBy={errors.team ? 'record-team-error' : undefined}
          />
        ) : (
          <p className="field-hint">활동 중인 팀이 없어요. 설정의 팀 관리에서 팀을 추가해주세요.</p>
        )}
        <FieldError id="record-team-error" message={errors.team} />
      </div>

      <div className="field" id="record-field-totalMinutes">
        <span className="field-label">{timeLabel}</span>
        <div className="dp-field">
          <DurationPicker
            id="record-total-time"
            value={draft.totalMinutes}
            onChange={onTotalMinutesChange}
            label={timeLabel}
            maxHours={23}
            invalid={Boolean(errors.totalMinutes)}
            describedBy={errors.totalMinutes ? 'record-time-error' : undefined}
          />
        </div>
        <FieldError id="record-time-error" message={errors.totalMinutes} />
      </div>

      {children}

      <div className="field">
        <label className="visually-hidden" htmlFor="record-memo">
          메모
        </label>
        <textarea
          id="record-memo"
          className="input"
          rows={3}
          maxLength={DATA_LIMITS.memo}
          value={draft.memo}
          placeholder={draft.kind === 'match' ? '오늘 경기에서 느낀 점' : '오늘 훈련에서 느낀 점'}
          onChange={(event) => onMemoChange(event.target.value)}
        />
      </div>
    </div>
  );
}

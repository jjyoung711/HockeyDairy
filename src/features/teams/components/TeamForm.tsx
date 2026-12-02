import { DurationPicker } from "../../../components/inputs/DurationPicker";
import { DATA_LIMITS } from "../../../domain/appDataSchema";
import { nameKey } from "../../../utils/text";
import { Icon } from "../../../components/ui/Icon";
import { TeamIcon } from "../../../components/ui/TeamIcon";
import { findTeamPreset, TEAM_PRESETS } from "../../../domain/teamPresets";
import { searchTeamDirectory } from "../../../domain/teamDirectory";
import { guessTeamColor, guessTeamIcon } from "../../../domain/teamGuess";
import { tintColor } from "../../../domain/teamColors";
import { TeamIconPicker } from "./TeamIconPicker";
import { TeamColorPicker } from "./TeamColorPicker";
import type { TeamFormErrors, TeamFormValue } from "../utils/teamValidation";
import "../teams.css";

interface TeamFormProps {
  value: TeamFormValue;
  onChange: (value: TeamFormValue) => void;
  errors?: TeamFormErrors;
  idPrefix: string;
  autoFocusName?: boolean;
  /** 팀 이름 입력에서 Enter를 눌렀을 때 */
  onNameEnter?: () => void;
  /** 다른 팀이 이미 쓰는 이름 (기본 선택지에서 고를 수 없게 표시) */
  takenNames?: readonly string[];
}

/**
 * 팀 한 개의 이름·기본 운동 시간·색상 입력만 담당한다. (최초 등록과 팀 관리에서 재사용)
 * 기본 운동 시간은 요일·시작 시각이 아니라 한 번 운동할 때의 소요 시간이다.
 */
export function TeamForm({
  value,
  onChange,
  errors = {},
  idPrefix,
  autoFocusName,
  onNameEnter,
  takenNames = [],
}: TeamFormProps) {
  const taken = new Set(takenNames.map(nameKey));
  const currentKey = nameKey(value.name);
  const nameId = `${idPrefix}-name`;
  // 이름을 치면 하키팀 목록에서 그 글자로 시작하는 팀 ('블' → 블랙나이츠, 블랙머신 …)
  const found = value.name.trim() ? searchTeamDirectory(value.name) : [];
  const pick = (name: string) => {
    const preset = findTeamPreset(name);
    onChange(
      preset
        ? { ...value, name, icon: preset.icon, color: preset.color }
        : {
            ...value,
            name,
            icon: guessTeamIcon(name, []),
            color: guessTeamColor(name, []),
          },
    );
  };
  const nameErrorId = `${idPrefix}-name-error`;
  const timeErrorId = `${idPrefix}-time-error`;
  return (
    <div className="team-form">
      <div className="field">
        <label className="field-label" htmlFor={nameId}>
          팀 이름
        </label>
        <input
          id={nameId}
          className="input"
          value={value.name}
          placeholder="팀 이름 검색 또는 입력"
          maxLength={DATA_LIMITS.teamName}
          autoComplete="off"
          enterKeyHint="done"
          autoFocus={autoFocusName}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? nameErrorId : undefined}
          onChange={(event) => onChange({ ...value, name: event.target.value })}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              onNameEnter?.();
            }
          }}
        />
        {found.length > 0 ? (
          <div
            className="chip-row team-presets team-search"
            role="group"
            aria-label="하키팀 찾기"
            data-testid={`${idPrefix}-search`}
          >
            {found.map((team) => {
              const key = nameKey(team.name);
              const isTaken = taken.has(key) && key !== currentKey;
              return (
                <button
                  key={team.name}
                  type="button"
                  className="chip chip--small"
                  aria-pressed={currentKey === key}
                  disabled={isTaken}
                  title={isTaken ? "이미 등록한 팀" : undefined}
                  onClick={() => pick(team.name)}
                >
                  {team.name}
                </button>
              );
            })}
          </div>
        ) : null}
        {found.length === 0 ? (
          <div
            className="chip-row team-presets"
            role="group"
            aria-label="팀 이름 선택지"
          >
            {TEAM_PRESETS.map((preset) => {
              const presetKey = nameKey(preset.name);
              const isTaken = taken.has(presetKey);
              return (
                <button
                  key={preset.name}
                  type="button"
                  className="chip chip--small"
                  aria-pressed={currentKey === presetKey}
                  disabled={isTaken}
                  title={isTaken ? "이미 등록한 팀" : undefined}
                  onClick={() =>
                    onChange({
                      ...value,
                      name: preset.name,
                      icon: preset.icon,
                      color: preset.color,
                      ...(preset.defaultMinutes ? { defaultMinutes: preset.defaultMinutes } : {}),
                    })
                  }
                >
                  <TeamIcon
                    icon={preset.icon}
                    color={preset.color}
                    size={20}
                    badge
                    className="chip-icon"
                  />
                  {preset.name}
                </button>
              );
            })}
          </div>
        ) : null}
        {errors.name ? (
          <p className="field-error" id={nameErrorId} role="alert">
            {errors.name}
          </p>
        ) : null}
      </div>
      <div className="field">
        <span className="field-label">기본 운동 시간</span>
        <div className="dp-field">
          <DurationPicker
            id={`${idPrefix}-time`}
            value={value.defaultMinutes}
            onChange={(defaultMinutes) =>
              onChange({ ...value, defaultMinutes })
            }
            label="기본 운동 시간"
            maxHours={12}
            invalid={Boolean(errors.defaultMinutes)}
            describedBy={errors.defaultMinutes ? timeErrorId : undefined}
          />
        </div>
        {errors.defaultMinutes ? (
          <p className="field-error" id={timeErrorId} role="alert">
            {errors.defaultMinutes}
          </p>
        ) : null}
      </div>
      <div className="field">
        <div className="field-label-row">
          <span className="field-label" id={`${idPrefix}-icon-label`}>
            팀 아이콘
          </span>
          {/* 달력 칸에 실제로 보일 모양을 그대로 보여준다 */}
          <span
            className="team-preview"
            data-testid="team-preview"
            title="달력에서 이렇게 보여요"
          >
            <Icon name="calendar" size={16} />
            <span
              className="team-preview-chip"
              style={{ background: tintColor(value.color, 0.14) }}
            >
              <TeamIcon icon={value.icon} color={value.color} size={13} />
              {value.defaultMinutes}
            </span>
          </span>
        </div>
        <TeamIconPicker
          value={value.icon}
          color={value.color}
          onChange={(icon) => onChange({ ...value, icon })}
          labelledBy={`${idPrefix}-icon-label`}
        />
      </div>
      <div className="field">
        <span className="field-label" id={`${idPrefix}-color-label`}>
          팀 색상
        </span>
        <TeamColorPicker
          value={value.color}
          onChange={(color) => onChange({ ...value, color })}
          labelledBy={`${idPrefix}-color-label`}
        />
      </div>
    </div>
  );
}

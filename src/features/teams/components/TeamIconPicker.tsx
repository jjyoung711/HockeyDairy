import { TeamIcon } from '../../../components/ui/TeamIcon';
import { TEAM_ICONS, TEAM_ICON_GROUP_LABELS, type TeamIconGroup, type TeamIconId } from '../../../domain/teamIcons';
import '../teams.css';

interface TeamIconPickerProps {
  value: TeamIconId;
  /** 도형은 고른 팀 색으로 미리 보여준다 */
  color: string;
  onChange: (icon: TeamIconId) => void;
  labelledBy?: string;
}

const GROUPS: readonly TeamIconGroup[] = ['shape', 'nature', 'animal'];

/** 팀 아이콘 선택 (도형·자연·동물) */
export function TeamIconPicker({ value, color, onChange, labelledBy }: TeamIconPickerProps) {
  return (
    <div className="icon-groups" role="radiogroup" aria-labelledby={labelledBy}>
      {GROUPS.map((group) => (
        <div key={group} className="icon-group" role="group" aria-label={TEAM_ICON_GROUP_LABELS[group]}>
          <div className="icon-grid">
            {TEAM_ICONS.filter((option) => option.group === group).map((option) => (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={option.id === value}
                aria-label={option.label}
                className="icon-option"
                onClick={() => onChange(option.id)}
              >
                <TeamIcon icon={option.id} color={color} size={26} />
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

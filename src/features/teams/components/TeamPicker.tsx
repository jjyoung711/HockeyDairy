import { TeamIcon } from '../../../components/ui/TeamIcon';
import type { Team } from '../../../domain/types';

interface TeamPickerProps {
  teams: readonly Team[];
  value: string | null;
  onChange: (teamId: string) => void;
  invalid?: boolean;
  labelledBy?: string;
  describedBy?: string;
}

/** 전달받은 팀 목록에서 하나를 고른다. (어떤 팀을 보여줄지는 상위에서 결정) */
export function TeamPicker({ teams, value, onChange, invalid, labelledBy, describedBy }: TeamPickerProps) {
  return (
    <div className="chip-row" role="radiogroup" aria-labelledby={labelledBy} aria-describedby={describedBy} aria-invalid={invalid || undefined}>
      {teams.map((team) => (
        <button
          key={team.id}
          type="button"
          role="radio"
          aria-checked={team.id === value}
          className="chip"
          onClick={() => onChange(team.id)}
        >
          <TeamIcon icon={team.icon} color={team.color} size={22} badge className="chip-icon" />
          <span className="chip-text">{team.name}</span>
          {!team.active ? <span className="chip-tag">숨김</span> : null}
        </button>
      ))}
    </div>
  );
}

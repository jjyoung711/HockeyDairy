import type { CSSProperties } from 'react';
import { Icon } from '../../../components/ui/Icon';
import { TEAM_COLORS } from '../../../domain/teamColors';
import '../teams.css';

interface TeamColorPickerProps {
  value: string;
  onChange: (color: string) => void;
  labelledBy?: string;
}

/** 팀 구분 색 선택 */
export function TeamColorPicker({ value, onChange, labelledBy }: TeamColorPickerProps) {
  return (
    <div className="color-grid" role="radiogroup" aria-labelledby={labelledBy}>
      {TEAM_COLORS.map((option) => {
        const selected = option.value.toLowerCase() === value.toLowerCase();
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={option.label}
            className="swatch"
            style={{ '--swatch': option.value } as CSSProperties}
            onClick={() => onChange(option.value)}
          >
            {selected ? <Icon name="check" size={20} strokeWidth={2.6} /> : null}
          </button>
        );
      })}
    </div>
  );
}

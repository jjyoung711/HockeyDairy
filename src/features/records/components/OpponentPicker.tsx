import { DATA_LIMITS } from '../../../domain/appDataSchema';
import { NameSuggestionInput } from './NameSuggestionInput';

interface OpponentPickerProps {
  inputId: string;
  value: string;
  onChange: (name: string) => void;
  suggestions: readonly string[];
  invalid?: boolean;
  describedBy?: string;
}

/** 처음에는 이름을 입력하고, 다음부터는 이전에 입력한 상대 팀 중에서 고른다. */
export function OpponentPicker({ inputId, value, onChange, suggestions, invalid, describedBy }: OpponentPickerProps) {
  return (
    <NameSuggestionInput
      inputId={inputId}
      value={value}
      onChange={onChange}
      suggestions={suggestions}
      placeholder="상대 팀 (몰라도 돼요)"
      maxLength={DATA_LIMITS.opponentName}
      suggestionLabel="이전에 입력한 상대 팀"
      newHint="새 상대 팀"
      invalid={invalid}
      describedBy={describedBy}
    />
  );
}

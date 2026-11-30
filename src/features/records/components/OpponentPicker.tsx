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

/** 이전에 입력한 상대 팀에서 고르거나, 글자를 치면 하키팀 목록에서 그 글자로 시작하는 팀을 고른다. */
export function OpponentPicker({ inputId, value, onChange, suggestions, invalid, describedBy }: OpponentPickerProps) {
  return (
    <NameSuggestionInput
      inputId={inputId}
      value={value}
      onChange={onChange}
      suggestions={suggestions}
      placeholder="상대 팀 (몰라도 돼요)"
      maxLength={DATA_LIMITS.opponentName}
      suggestionLabel="상대 팀 고르기"
      searchDirectory
      newHint="새 상대 팀"
      invalid={invalid}
      describedBy={describedBy}
    />
  );
}

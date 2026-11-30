import { cx } from '../../../components/ui/cx';
import { searchTeamDirectory } from '../../../domain/teamDirectory';
import { findSameName, nameKey, normalizeName } from '../../../utils/text';
import '../records.css';

interface NameSuggestionInputProps {
  inputId: string;
  value: string;
  onChange: (value: string) => void;
  suggestions: readonly string[];
  placeholder: string;
  maxLength: number;
  suggestionLabel: string;
  /** 이미 있는 이름과 같을 때의 안내 (없으면 칩 강조만으로 알린다) */
  existingHint?: string;
  newHint: string;
  invalid?: boolean;
  describedBy?: string;
  /** 입력하면 하키팀 목록에서도 그 글자로 시작하는 팀을 보여준다 */
  searchDirectory?: boolean;
}

const MAX_CHIPS = 8;

/** 이름 입력 + 이전에 입력한 이름 칩. 같은 이름(공백·대소문자 차이 포함)은 기존 항목으로 표시한다. */
export function NameSuggestionInput({
  inputId,
  value,
  onChange,
  suggestions,
  placeholder,
  maxLength,
  suggestionLabel,
  existingHint,
  newHint,
  invalid,
  describedBy,
  searchDirectory,
}: NameSuggestionInputProps) {
  const query = nameKey(value);
  const exact = findSameName(suggestions, value);
  const used = (query ? suggestions.filter((name) => nameKey(name).includes(query)) : suggestions).slice(0, MAX_CHIPS);
  // 하키팀 목록: '블'만 쳐도 '블'로 시작하는 팀이 모두 뜬다 (이미 위에 있는 이름은 빼고)
  const found = searchDirectory && query ? searchTeamDirectory(value).map((team) => team.name).filter((name) => !used.some((item) => nameKey(item) === nameKey(name))) : [];
  const chips = [...used, ...found];
  const hintId = `${inputId}-hint`;
  const hasValue = normalizeName(value).length > 0;
  const hintText = exact ? existingHint : newHint;
  const showHint = hasValue && Boolean(hintText);

  return (
    <div className="name-suggest">
      <input
        id={inputId}
        className="input"
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        autoComplete="off"
        enterKeyHint="done"
        aria-invalid={invalid || undefined}
        aria-describedby={[describedBy, showHint ? hintId : null].filter(Boolean).join(' ') || undefined}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
      />
      {chips.length > 0 ? (
        <div className="chip-row name-suggest-chips" role="group" aria-label={suggestionLabel} data-testid={`${inputId}-suggestions`}>
          {chips.map((name) => (
            <button
              key={name}
              type="button"
              className={cx('chip chip--small', exact === name && 'is-selected')}
              aria-pressed={exact === name}
              onClick={() => onChange(name)}
            >
              <span className="chip-text">{name}</span>
            </button>
          ))}
        </div>
      ) : null}
      {showHint ? (
        <p className="field-hint" id={hintId}>
          {hintText}
        </p>
      ) : null}
    </div>
  );
}

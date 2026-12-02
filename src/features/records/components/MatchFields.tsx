import { ScorePicker } from '../../../components/inputs/ScorePicker';
import type { MatchResult } from '../../../domain/matchResult';
import { normalizeName } from '../../../utils/text';
import { MatchResultBadge } from './MatchResultBadge';
import { OpponentPicker } from './OpponentPicker';
import type { RecordFieldErrors } from '../utils/recordValidation';
import '../records.css';

interface MatchFieldsProps {
  myTeamName: string;
  opponentName: string;
  myScore: number | null;
  opponentScore: number | null;
  /** 점수에서 계산한 결과 (둘 중 하나라도 미입력이면 null) */
  result: MatchResult | null;
  opponentSuggestions: readonly string[];
  errors: Pick<RecordFieldErrors, 'opponent' | 'score'>;
  onOpponentNameChange: (name: string) => void;
  onMyScoreChange: (score: number | null) => void;
  onOpponentScoreChange: (score: number | null) => void;
  /** 내가 넣은 골·받은 페널티 */
  myGoals: number;
  myPenalties: number;
  onMyGoalsChange: (value: number) => void;
  onMyPenaltiesChange: (value: number) => void;
}

/** − 숫자 + (0~99) */
function Counter({ id, label, value, onChange }: { id: string; label: string; value: number; onChange: (value: number) => void }) {
  return (
    <div className="personal-counter" id={id} role="group" aria-label={label}>
      <span className="personal-label">{label}</span>
      <span className="personal-steps">
        <button type="button" className="score-step" aria-label={`${label} 하나 빼기`} disabled={value <= 0} onClick={() => onChange(Math.max(0, value - 1))}>
          −
        </button>
        <b className="personal-value" aria-live="polite" data-testid={`${id}-value`}>
          {value}
        </b>
        <button type="button" className="score-step" aria-label={`${label} 하나 더하기`} disabled={value >= 99} onClick={() => onChange(Math.min(99, value + 1))}>
          +
        </button>
      </span>
    </div>
  );
}

/** 상대 팀·점수·결과 입력만 처리한다. */
export function MatchFields(props: MatchFieldsProps) {
  const { myTeamName, opponentName, myScore, opponentScore, result, errors } = props;
  const opponentLabel = normalizeName(opponentName) || '상대 팀';

  return (
    <>
      <div className="field" id="record-field-opponent">
        <label className="visually-hidden" htmlFor="record-opponent">
          상대 팀
        </label>
        <OpponentPicker
          inputId="record-opponent"
          value={opponentName}
          onChange={props.onOpponentNameChange}
          suggestions={props.opponentSuggestions}
          invalid={Boolean(errors.opponent)}
          describedBy={errors.opponent ? 'record-opponent-error' : undefined}
        />
        {errors.opponent ? (
          <p className="field-error" id="record-opponent-error" role="alert">
            {errors.opponent}
          </p>
        ) : null}
      </div>

      {/* 점수판: 양 팀 이름과 점수, 가운데는 VS → 점수를 다 넣으면 승·무·패. 점수는 몰라도 저장된다 */}
      <div className="field" id="record-field-score">
        <div className="field-label-row">
          <span className="field-label">점수</span>
          {myScore !== null || opponentScore !== null ? (
            <button
              type="button"
              className="text-btn score-clear"
              onClick={() => {
                props.onMyScoreChange(null);
                props.onOpponentScoreChange(null);
              }}
            >
              점수 지우기
            </button>
          ) : (
            <span className="field-optional">몰라도 돼요</span>
          )}
        </div>
        <div className="scoreboard" role="group" aria-label={`${myTeamName} 대 ${opponentLabel} 점수`}>
          <ScorePicker
            id="record-my-score"
            label={myTeamName}
            value={myScore}
            onChange={props.onMyScoreChange}
            invalid={Boolean(errors.score) && myScore === null}
            describedBy={errors.score ? 'record-score-error' : undefined}
          />
          <span className="scoreboard-mid" aria-live="polite" data-testid="match-result">
            {result && myScore !== null && opponentScore !== null ? (
              <MatchResultBadge result={result} size="md" />
            ) : (
              <span className="versus-vs">VS</span>
            )}
          </span>
          <ScorePicker
            id="record-opponent-score"
            label={opponentLabel}
            value={opponentScore}
            onChange={props.onOpponentScoreChange}
            invalid={Boolean(errors.score) && opponentScore === null}
            describedBy={errors.score ? 'record-score-error' : undefined}
          />
        </div>
        {errors.score ? (
          <p className="field-error" id="record-score-error" role="alert">
            {errors.score}
          </p>
        ) : null}
      </div>

      {/* 나의 기록: 내가 넣은 골, 내가 받은 페널티 */}
      <div className="field" id="record-field-personal">
        <span className="field-label">나의 기록</span>
        <div className="personal-row">
          <Counter id="record-my-goals" label="골" value={props.myGoals} onChange={props.onMyGoalsChange} />
          <Counter id="record-my-penalties" label="페널티" value={props.myPenalties} onChange={props.onMyPenaltiesChange} />
        </div>
      </div>
    </>
  );
}

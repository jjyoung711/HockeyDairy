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
    </>
  );
}

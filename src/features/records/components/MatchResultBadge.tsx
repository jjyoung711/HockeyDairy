import { cx } from '../../../components/ui/cx';
import { MATCH_RESULT_LABELS, type MatchResult } from '../../../domain/matchResult';
import '../records.css';

/** 승·패·무 표시 (색과 함께 글자로도 표시) */
export function MatchResultBadge({ result, size = 'sm' }: { result: MatchResult; size?: 'sm' | 'md' }) {
  return (
    <span className={cx('result-badge', `result-badge--${result}`, size === 'md' && 'result-badge--md')} data-result={result}>
      {MATCH_RESULT_LABELS[result]}
    </span>
  );
}

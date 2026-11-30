import { TeamIcon } from '../../../components/ui/TeamIcon';
import { cx } from '../../../components/ui/cx';
import { getMatchResultOrNull } from '../../../domain/matchResult';
import { TRAINING_SKILLS } from '../../../domain/trainingSkills';
import { formatHoursMinutes } from '../../../utils/formatDuration';
import { formatDateShort } from '../../../utils/localDate';
import { IMPORT_MAX_LINES, isNewTeamId, type ImportParseResult, type ImportRow } from '../utils/parseRecordText';
import '../import.css';

/** 한 번에 그리는 줄 수 (넘으면 숫자로만 알린다) */
const SHOW_LIMIT = 400;
const RESULT_LABEL = { win: '승', draw: '무', loss: '패' } as const;

function ReadyRow({ row, showYear }: { row: Extract<ImportRow, { status: 'ready' }>; showYear: boolean }) {
  const { input, team } = row;
  const details: string[] = [];
  if (input.kind === 'training') {
    const skills = TRAINING_SKILLS.filter((skill) => skill.id in input.skillMinutes).map((skill) => skill.label);
    if (skills.length > 0) details.push(skills.join(' · '));
  }
  if (input.memo) details.push(input.memo);
  if (row.note) details.push(row.note);
  const result = input.kind === 'match' ? getMatchResultOrNull(input.myScore, input.opponentScore) : null;
  return (
    <li className="import-row" data-status="ready" data-line={row.line}>
      <span className="import-date">
        {/* 연도는 바뀔 때만 */}
        {showYear ? <span className="import-year">{input.date.slice(0, 4)}</span> : null}
        {formatDateShort(input.date)}
      </span>
      <span className="import-main">
        <span className="import-line1">
          <TeamIcon icon={team.icon} color={team.color} size={16} />
          <b className="import-team">{team.name}</b>
          {isNewTeamId(team.id) ? <span className="import-kind import-kind--new">새 팀</span> : null}
          {input.kind === 'match' ? (
            <span className="import-kind import-kind--match">
              {result ? `${RESULT_LABEL[result]} ${input.myScore}:${input.opponentScore}` : '경기'}
            </span>
          ) : null}
          <span className="import-minutes">{formatHoursMinutes(input.totalMinutes)}</span>
        </span>
        {input.kind === 'match' ? <span className="import-detail">vs {input.opponentName}</span> : null}
        {details.length > 0 ? <span className="import-detail">{details.join(' · ')}</span> : null}
      </span>
    </li>
  );
}

function ProblemRow({ row }: { row: Extract<ImportRow, { status: 'error' | 'skipped' }> }) {
  return (
    <li className={cx('import-row', 'import-row--problem', row.status === 'error' && 'is-error')} data-status={row.status} data-line={row.line}>
      <span className="import-lineno" aria-label={`${row.line}번째 줄`}>
        {row.line}
      </span>
      <span className="import-main">
        <span className="import-reason">{row.reason}</span>
        <span className="import-original">{row.text}</span>
      </span>
    </li>
  );
}

/** 붙여 넣은 글을 읽은 결과: 확인할 줄을 먼저, 그 아래 넣을 기록 */
export function ImportPreview({ result }: { result: ImportParseResult }) {
  const problems = result.rows.filter((row): row is Extract<ImportRow, { status: 'error' | 'skipped' }> => row.status !== 'ready');
  const ready = result.rows.filter((row): row is Extract<ImportRow, { status: 'ready' }> => row.status === 'ready');
  const years = [...new Set(ready.map((row) => row.input.date.slice(0, 4)))].sort();

  return (
    <section className="import-preview" aria-labelledby="import-preview-title" data-testid="import-preview">
      <div className="import-summary">
        <h2 className="import-preview-title" id="import-preview-title">
          <b data-testid="import-ready-count">{result.readyCount}</b>개
        </h2>
        <p className="import-summary-sub">
          {years.length > 0 ? `${years[0]}${years.length > 1 ? `~${years[years.length - 1]}` : ''}년` : '읽은 기록 없음'}
          {result.errorCount > 0 ? <span className="import-count-error"> · 못 읽은 줄 {result.errorCount}</span> : null}
          {result.skippedCount > 0 ? <span> · 건너뛸 줄 {result.skippedCount}</span> : null}
        </p>
      </div>
      {result.truncated ? (
        <p className="field-error" role="alert">
          한 번에 {IMPORT_MAX_LINES}줄까지 읽어요. 나머지는 나눠서 넣어주세요.
        </p>
      ) : null}

      {problems.length > 0 ? (
        <div className="import-group">
          <h3 className="import-group-title">빼는 줄</h3>
          <ol className="import-rows" aria-label="넣지 않는 줄">
            {problems.slice(0, SHOW_LIMIT).map((row) => (
              <ProblemRow key={row.line} row={row} />
            ))}
          </ol>
          {problems.length > SHOW_LIMIT ? <p className="import-more">외 {problems.length - SHOW_LIMIT}줄</p> : null}
        </div>
      ) : null}

      {ready.length > 0 ? (
        <div className="import-group">
          {problems.length > 0 ? <h3 className="import-group-title">넣을 기록</h3> : null}
          <ol className="import-rows" aria-label="넣을 기록">
            {ready.slice(0, SHOW_LIMIT).map((row, index) => (
              <ReadyRow key={row.line} row={row} showYear={index === 0 || ready[index - 1]?.input.date.slice(0, 4) !== row.input.date.slice(0, 4)} />
            ))}
          </ol>
          {ready.length > SHOW_LIMIT ? <p className="import-more">외 {ready.length - SHOW_LIMIT}개</p> : null}
        </div>
      ) : null}
    </section>
  );
}

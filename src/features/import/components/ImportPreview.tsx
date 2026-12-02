import { useCallback, useEffect, useRef } from 'react';
import { TeamIcon } from '../../../components/ui/TeamIcon';
import { cx } from '../../../components/ui/cx';
import { getMatchResultOrNull } from '../../../domain/matchResult';
import { TRAINING_SKILLS } from '../../../domain/trainingSkills';
import { formatHoursMinutes } from '../../../utils/formatDuration';
import { formatDateShort } from '../../../utils/localDate';
import { choiceOf, convertInput, isChoosable, rowKey, type ImportChoice } from '../utils/importDecisions';
import { IMPORT_MAX_LINES, isNewTeamId, type ImportParseResult, type ImportRow } from '../utils/parseRecordText';
import '../import.css';

/** 한 번에 그리는 줄 수 (넘으면 숫자로만 알린다) */
const SHOW_LIMIT = 400;
const RESULT_LABEL = { win: '승', draw: '무', loss: '패' } as const;
const CHOICES: readonly { id: ImportChoice; label: string }[] = [
  { id: 'training', label: '훈련' },
  { id: 'match', label: '경기' },
  { id: 'delete', label: '삭제' },
];
/** 손가락을 끌다 화면 위·아래 끝에 닿으면 저절로 넘긴다 (아래는 '넣기' 버튼 칸만큼 더 넓게) */
const EDGE_TOP = 100;
const EDGE_BOTTOM = 150;
const SCROLL_STEP = 14;
/** 이만큼 끌어야 저절로 넘기기 시작 (처음 누른 줄이 화면 끝에 있어도 바로 밀리지 않도록) */
const DRAG_START = 16;

interface ReviewProps {
  result: ImportParseResult;
  /** 팀 이름 없는 일정이 들어갈 팀 이름 (기본 팀 미정) */
  fallbackName: string;
  chosen: ReadonlyMap<string, ImportChoice>;
  onChoose: (keys: readonly string[], choice: ImportChoice) => void;
  /** 고른 대로 넣을 기록 수 */
  count: number;
}

function dateOf(row: ImportRow): string | null {
  if (row.status === 'error') return row.review?.date ?? null;
  return row.input?.date ?? null;
}

/** 사람이 고를 때 덜 중요한 안내 (팀·상대는 줄에 이미 보인다) */
const QUIET_NOTES = new Set(['팀 이름 없는 하키 일정', '상대 팀 없음', '점수 추가', '점수 바꾸기']);

/** 원래 일정 제목 */
function titleOf(row: ImportRow): string {
  if (row.status === 'error') return row.review?.title || row.text;
  return row.title || row.text;
}

/**
 * 한 줄: 맨 위에 원래 일정 제목(무엇이 들어가는지), 그 아래에 어느 팀·훈련/경기·시간으로 들어가는지.
 * ('팀 미정'으로 들어가는 줄도 원래 제목을 보고 하키인지 고를 수 있게)
 */
function RowInfo({ row, choice, fallbackName }: { row: ImportRow; choice: ImportChoice | null; fallbackName: string }) {
  const input = row.status === 'error' ? null : row.input;
  const team = row.status === 'error' ? undefined : row.team;
  const title = titleOf(row);
  if (!input || !team) {
    // 팀을 모르는 줄: 고르면 '팀 이름 없는 일정' 팀으로 들어간다
    return (
      <span className="import-main">
        <b className="import-title">{title}</b>
        <span className="import-detail">
          {choice === 'training' || choice === 'match' ? `${fallbackName} · ${choice === 'match' ? '경기 1시간' : '훈련'}` : row.status === 'ready' ? '' : row.reason}
        </span>
      </span>
    );
  }
  // 그날 경기에 점수 넣기는 경기 그대로
  const update = row.status === 'ready' && row.update ? row.update : null;
  const shown = !update && (choice === 'training' || choice === 'match') ? convertInput(input, choice, team.defaultMinutes) : input;
  const details: string[] = [];
  if (shown.kind === 'training' && input.kind === 'training') {
    const skills = TRAINING_SKILLS.filter((skill) => skill.id in input.skillMinutes).map((skill) => skill.label);
    if (skills.length > 0) details.push(skills.join(' · '));
  }
  if (row.status === 'ready' && row.note) details.push(...row.note.split(' · ').filter((note) => !QUIET_NOTES.has(note)));
  if (row.status === 'skipped') details.push(row.reason);
  const result = shown.kind === 'match' ? getMatchResultOrNull(shown.myScore, shown.opponentScore) : null;
  return (
    <span className="import-main">
      <b className="import-title">{title}</b>
      <span className="import-line1 import-into">
        <TeamIcon icon={team.icon} color={team.color} size={14} />
        <span className="import-team-name">{team.name}</span>
        {isNewTeamId(team.id) ? <span className="import-kind import-kind--new">새 팀</span> : null}
        {update ? <span className="import-kind import-kind--update">{update.before.kind === 'match' && update.before.myScore !== null ? '점수 바꾸기' : '점수 추가'}</span> : null}
        <span className="import-into-text">
          {shown.kind === 'match' ? `경기${shown.opponentName ? ` vs ${shown.opponentName}` : ''}` : '훈련'} · {formatHoursMinutes(shown.totalMinutes)}
        </span>
        {shown.kind === 'match' && result ? <span className="import-kind import-kind--match">{`${RESULT_LABEL[result]} ${shown.myScore}:${shown.opponentScore}`}</span> : null}
      </span>
      {details.length > 0 ? <span className="import-detail">{details.join(' · ')}</span> : null}
    </span>
  );
}

/**
 * 복원 전에 줄마다 훈련·경기·삭제를 고르는 목록.
 * 버튼을 누른 채 위아래로 끌면 지나가는 줄이 모두 같은 것으로 골라진다 (훈련 훈련 훈련 → 한 번에).
 */
export function ImportPreview({ result, fallbackName, chosen, onChoose, count }: ReviewProps) {
  const choosable = result.rows.filter(isChoosable);
  const doubt = choosable.filter((row) => row.status !== 'skipped' && !(row.status === 'ready' && !row.doubtful));
  const ready = choosable.filter((row) => row.status === 'ready' && !row.doubtful);
  const already = choosable.filter((row) => row.status === 'skipped');
  const broken = result.rows.filter((row) => !isChoosable(row));
  const groups = [
    { id: 'doubt', title: '확인할 일정', hint: '하키인지 애매해요. 넣을 것만 훈련·경기로 골라 주세요.', rows: doubt },
    { id: 'ready', title: '넣을 기록', hint: null, rows: ready },
    { id: 'already', title: '이미 있는 기록', hint: null, rows: already },
  ].filter((group) => group.rows.length > 0);
  // 화면에 보이는 순서 (끌어서 고를 때 사이에 건너뛴 줄도 채운다)
  const order = groups.flatMap((group) => group.rows.slice(0, SHOW_LIMIT).map(rowKey));
  const years = [...new Set(choosable.map(dateOf).filter((date): date is string => date !== null).map((date) => date.slice(0, 4)))].sort();

  const paint = useRef<{ choice: ImportChoice; last: string; x: number; y: number; startY: number } | null>(null);
  const frame = useRef<number | null>(null);
  const latest = useRef({ order, onChoose });
  latest.current = { order, onChoose };

  const paintAt = useCallback((x: number, y: number) => {
    const state = paint.current;
    if (!state) return;
    state.x = x;
    state.y = y;
    // 손가락 아래가 줄이 아니면(아래 '넣기' 버튼 칸 등) 바로 위쪽 줄로
    let key: string | undefined;
    for (let dy = 0; dy <= 160 && !key; dy += 8) key = (document.elementFromPoint(x, y - dy) as HTMLElement | null)?.closest<HTMLElement>('[data-review-key]')?.dataset.reviewKey;
    if (!key || key === state.last) return;
    const { order: keys, onChoose: choose } = latest.current;
    const from = keys.indexOf(state.last);
    const to = keys.indexOf(key);
    if (to < 0) return;
    // 빨리 끌어 건너뛴 줄까지 같이
    const range = from < 0 ? [key] : keys.slice(Math.min(from, to), Math.max(from, to) + 1);
    choose(range, state.choice);
    state.last = key;
  }, []);

  const stop = useCallback(() => {
    paint.current = null;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }, []);

  useEffect(() => {
    const move = (event: PointerEvent) => {
      if (!paint.current) return;
      event.preventDefault();
      paintAt(event.clientX, event.clientY);
    };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      stop();
    };
  }, [paintAt, stop]);

  // 목록을 담아 위아래로 넘기는 칸 (앱 화면이 window가 아니라 안쪽 칸에서 넘어간다)
  const listRef = useRef<HTMLElement | null>(null);
  const scroller = (): HTMLElement => {
    for (let node = listRef.current?.parentElement ?? null; node; node = node.parentElement) {
      const overflow = getComputedStyle(node).overflowY;
      if ((overflow === 'auto' || overflow === 'scroll') && node.scrollHeight > node.clientHeight) return node;
    }
    return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
  };

  const autoScroll = () => {
    const state = paint.current;
    if (!state) return;
    const box = scroller();
    const rect = box === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : box.getBoundingClientRect();
    const goingDown = state.y > state.startY + DRAG_START;
    const goingUp = state.y < state.startY - DRAG_START;
    const step = goingDown && state.y > rect.bottom - EDGE_BOTTOM ? SCROLL_STEP : goingUp && state.y < rect.top + EDGE_TOP ? -SCROLL_STEP : 0;
    if (step !== 0) {
      box.scrollBy(0, step);
      paintAt(state.x, state.y);
    }
    frame.current = requestAnimationFrame(autoScroll);
  };

  const begin = (event: React.PointerEvent<HTMLButtonElement>, key: string, choice: ImportChoice) => {
    if (event.button !== 0) return;
    event.preventDefault();
    // 손가락이 버튼 밖으로 나가도 계속 받도록 버튼에 묶인 포인터를 푼다
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    paint.current = { choice, last: key, x: event.clientX, y: event.clientY, startY: event.clientY };
    onChoose([key], choice);
    if (frame.current === null) frame.current = requestAnimationFrame(autoScroll);
  };

  const renderRow = (row: ImportRow, showYear: boolean) => {
    const key = rowKey(row);
    const choice = choiceOf(row, chosen);
    const date = dateOf(row);
    return (
      <li key={key} className={cx('import-row', 'import-row--review', choice === 'delete' && 'is-deleted')} data-status={row.status} data-line={row.line} data-review-key={key} data-choice={choice ?? undefined}>
        <span className="import-date">
          {showYear && date ? <span className="import-year">{date.slice(0, 4)}</span> : null}
          {date ? formatDateShort(date) : row.line}
        </span>
        <RowInfo row={row} choice={choice} fallbackName={fallbackName} />
        <span className="review-choices" role="radiogroup" aria-label={`${date ? formatDateShort(date) : ''} 넣기`}>
          {CHOICES.map((option) => (
            <button
              key={option.id}
              type="button"
              role="radio"
              // 이미 있는 경기에 점수를 넣는 줄은 훈련으로 바꿀 수 없다
              disabled={row.status === 'ready' && row.update !== undefined && option.id === 'training'}
              aria-checked={(row.status === 'ready' && row.update !== undefined && choice === 'training' ? 'match' : choice) === option.id}
              className={cx('review-choice', `review-choice--${option.id}`)}
              onPointerDown={(event) => begin(event, key, option.id)}
              onClick={(event) => {
                // 키보드로 고를 때 (손가락·마우스는 누르는 순간 이미 골랐다)
                if (event.detail === 0) onChoose([key], option.id);
              }}
            >
              {option.label}
            </button>
          ))}
        </span>
      </li>
    );
  };

  return (
    <section ref={listRef} className="import-preview" aria-labelledby="import-preview-title" data-testid="import-preview">
      <div className="import-summary">
        <h2 className="import-preview-title" id="import-preview-title">
          <b data-testid="import-ready-count">{count}</b>개
        </h2>
        <p className="import-summary-sub">
          {years.length > 0 ? `${years[0]}${years.length > 1 ? `~${years[years.length - 1]}` : ''}년` : '읽은 기록 없음'}
          {doubt.length > 0 ? <span className="import-count-doubt"> · 확인할 일정 {doubt.length}</span> : null}
          {already.length > 0 ? <span> · 이미 있는 기록 {already.length}</span> : null}
          {broken.length > 0 ? <span className="import-count-error"> · 못 읽은 줄 {broken.length}</span> : null}
        </p>
        <p className="review-tip">훈련·경기·삭제를 누른 채 위아래로 끌면 한 번에 골라져요</p>
      </div>
      {result.truncated ? (
        <p className="field-error" role="alert">
          한 번에 {IMPORT_MAX_LINES}줄까지 읽어요. 나머지는 나눠서 넣어주세요.
        </p>
      ) : null}

      {groups.map((group) => (
        <div key={group.id} className="import-group" data-testid={`review-${group.id}`}>
          <div className="review-group-head">
            <h3 className="import-group-title">
              {group.title} <b>{group.rows.length}</b>
            </h3>
            <span className="review-bulk" role="group" aria-label={`${group.title} 모두`}>
              {CHOICES.map((option) => (
                <button key={option.id} type="button" className="review-bulk-button" onClick={() => onChoose(group.rows.map(rowKey), option.id)}>
                  모두 {option.label}
                </button>
              ))}
            </span>
          </div>
          {group.hint ? <p className="review-hint">{group.hint}</p> : null}
          <ol className="import-rows" aria-label={group.title}>
            {group.rows.slice(0, SHOW_LIMIT).map((row, index) => {
              const previous = index > 0 ? dateOf(group.rows[index - 1] as ImportRow) : null;
              const date = dateOf(row);
              return renderRow(row, index === 0 || (date !== null && previous?.slice(0, 4) !== date.slice(0, 4)));
            })}
          </ol>
          {group.rows.length > SHOW_LIMIT ? <p className="import-more">외 {group.rows.length - SHOW_LIMIT}개 (모두 버튼으로 고를 수 있어요)</p> : null}
        </div>
      ))}

      {broken.length > 0 ? (
        <div className="import-group" data-testid="review-broken">
          <h3 className="import-group-title">
            못 읽은 줄 <b>{broken.length}</b>
          </h3>
          <ol className="import-rows" aria-label="못 읽은 줄">
            {broken.slice(0, SHOW_LIMIT).map((row) => (
              <li key={rowKey(row)} className="import-row import-row--problem is-error" data-status={row.status} data-line={row.line}>
                <span className="import-lineno" aria-label={`${row.line}번째 줄`}>
                  {row.line}
                </span>
                <span className="import-main">
                  <span className="import-reason">{row.status === 'ready' ? '' : row.reason}</span>
                  <span className="import-original">{row.text}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  );
}

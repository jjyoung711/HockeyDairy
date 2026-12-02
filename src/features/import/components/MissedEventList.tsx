import { useState } from 'react';
import { Icon } from '../../../components/ui/Icon';
import { isUndecidedTeamName } from '../../../domain/teamGuess';
import type { Team, TeamId } from '../../../domain/types';
import { UNDECIDED_CHOICE, type MissedEvent } from '../utils/calendarFeed';

const PAGE = 30;

interface MissedEventListProps {
  items: readonly MissedEvent[];
  teams: readonly Team[];
  /** 넣는 중인 일정 열쇠 */
  busyKey: string | null;
  onAdd: (item: MissedEvent, kind: 'training' | 'match', team: TeamId | typeof UNDECIDED_CHOICE) => void;
  onDismiss: (item: MissedEvent) => void;
}

/** 올해면 '11.15', 다른 해면 '25.11.15' */
function shortDate(date: string): string {
  const [year, month, day] = date.split('-');
  const short = `${Number(month)}.${Number(day)}`;
  return Number(year) === new Date().getFullYear() ? short : `${String(year).slice(2)}.${short}`;
}

/**
 * 자동으로 넣지 않은 하키 의심 일정: 날짜 · 캘린더 제목 그대로 · 뺀 이유.
 * 팀을 고르고 훈련·경기를 누르면 기록으로 넣고, ✕는 목록에서 뺀다.
 */
export function MissedEventList({ items, teams, busyKey, onAdd, onDismiss }: MissedEventListProps) {
  const [shown, setShown] = useState(PAGE);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const choices = teams.filter((team) => team.active && !isUndecidedTeamName(team.name));
  if (items.length === 0) return null;

  return (
    <div className="sync-missed" data-testid="sync-missed">
      <p className="sync-missed-title">
        빠진 일정 <b data-testid="missed-count">{items.length}</b>
      </p>
      <ul className="missed-list">
        {items.slice(0, shown).map((item) => {
          const team = picked[item.key] ?? (item.teamId && choices.some((choice) => choice.id === item.teamId) ? item.teamId : UNDECIDED_CHOICE);
          const busy = busyKey === item.key;
          return (
            <li key={item.key} className="missed-row" data-testid="missed-row">
              <span className="missed-main">
                <span className="missed-date">
                  {shortDate(item.date)}
                  {item.time ? ` · ${item.time}` : ''}
                </span>
                <b className="missed-title">{item.title}</b>
                <span className="missed-reason">{item.reason}</span>
                <span className="missed-actions">
                  <select
                    className="missed-team"
                    aria-label={`${item.title} 팀`}
                    value={team}
                    disabled={busy}
                    onChange={(event) => setPicked((current) => ({ ...current, [item.key]: event.target.value }))}
                  >
                    {choices.map((choice) => (
                      <option key={choice.id} value={choice.id}>
                        {choice.name}
                      </option>
                    ))}
                    <option value={UNDECIDED_CHOICE}>팀 미정</option>
                  </select>
                  <button
                    type="button"
                    className={`missed-add missed-add--training${item.kind === 'training' ? ' is-suggested' : ''}`}
                    disabled={busyKey !== null}
                    onClick={() => onAdd(item, 'training', team)}
                  >
                    훈련
                  </button>
                  <button
                    type="button"
                    className={`missed-add missed-add--match${item.kind === 'match' ? ' is-suggested' : ''}`}
                    disabled={busyKey !== null}
                    onClick={() => onAdd(item, 'match', team)}
                  >
                    경기
                  </button>
                  <button type="button" className="missed-dismiss" aria-label={`${item.title} 빼기`} disabled={busyKey !== null} onClick={() => onDismiss(item)}>
                    <Icon name="close" size={18} />
                  </button>
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      {items.length > shown ? (
        <button type="button" className="missed-more" onClick={() => setShown((count) => count + PAGE)}>
          {items.length - shown}개 더
        </button>
      ) : null}
    </div>
  );
}

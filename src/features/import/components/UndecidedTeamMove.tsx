import { useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { TeamIcon } from '../../../components/ui/TeamIcon';
import { useToast } from '../../../components/ui/Toast';
import { DATA_LIMITS } from '../../../domain/appDataSchema';
import { shortNamesOf } from '../../../domain/teamDirectory';
import { guessTeamInput, isUndecidedTeamName } from '../../../domain/teamGuess';
import type { Team } from '../../../domain/types';
import { useHockeyData } from '../../../state/useHockeyData';
import { nameKey, normalizeName } from '../../../utils/text';

/** 받침에 맞춘 '로'/'으로' ('블랙핑크로', '퀸즈로', '하미자로', '캐피탈스로', '엘랑으로') */
function withRo(word: string): string {
  const last = word.trim().slice(-1);
  const code = last.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return `${word}(으)로`;
  const final = code % 28;
  return final === 0 || final === 8 ? `${word}로` : `${word}으로`;
}

/** 적은 이름에 맞는 등록한 팀 ('블핑' = 블랙핑크) */
function registeredTeam(name: string, teams: readonly Team[]): Team | null {
  const key = nameKey(name);
  if (!key) return null;
  const compact = name.replace(/\s+/gu, '');
  return teams.find((team) => nameKey(team.name) === key || shortNamesOf(team.name).includes(compact)) ?? null;
}

/**
 * 팀 미정 기록을 한 번에 한 팀으로: 처음 하키를 시작하면 팀이 하나라 캘린더에 '하키'라고만 적어
 * 팀 미정이 많아진다. 팀 이름을 적고 누르면 팀 미정 기록이 모두 그 팀으로 바뀐다 (없는 팀이면 새로 만든다).
 */
export function UndecidedTeamMove() {
  const { data, actions } = useHockeyData();
  const toast = useToast();
  const [name, setName] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const undecidedIds = data.teams.filter((team) => isUndecidedTeamName(team.name)).map((team) => team.id);
  const count = data.records.filter((record) => undecidedIds.includes(record.teamId)).length;
  if (count === 0) return null;

  const choices = data.teams.filter((team) => team.active && !isUndecidedTeamName(team.name));
  const typed = normalizeName(name);
  const match = registeredTeam(typed, choices);
  const shown = match?.name ?? typed;
  const invalid = !typed || isUndecidedTeamName(typed) || typed.length > DATA_LIMITS.teamName;

  const move = async () => {
    setBusy(true);
    const target = match ? { teamId: match.id } : { input: guessTeamInput(typed, data.teams, 90) };
    const result = await actions.moveTeamRecords(undecidedIds, target);
    setBusy(false);
    setConfirmOpen(false);
    if (!result.ok) {
      toast.show(result.error, { tone: 'error' });
      return;
    }
    setName('');
    toast.show(`팀 미정 ${result.value.moved}개를 ${withRo(result.value.team.name)} 바꿨어요`);
  };

  return (
    <section className="sync-card section undecided-move" data-testid="undecided-move">
      <p className="sync-status-name">
        팀 미정 <b className="undecided-count">{count}</b>
      </p>
      {choices.length > 0 ? (
        <div className="chip-row" role="group" aria-label="등록한 팀">
          {choices.map((team) => (
            <button key={team.id} type="button" className="chip chip--small" aria-pressed={match?.id === team.id} onClick={() => setName(team.name)}>
              <TeamIcon icon={team.icon} color={team.color} size={20} badge className="chip-icon" />
              {team.name}
            </button>
          ))}
        </div>
      ) : null}
      <input
        className="input"
        aria-label="바꿀 팀 이름"
        placeholder="팀 이름"
        autoComplete="off"
        maxLength={DATA_LIMITS.teamName}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <Button block disabled={invalid || busy} onClick={() => setConfirmOpen(true)}>
        {invalid ? `${count}개 팀 바꾸기` : `${count}개를 ${withRo(shown)} 바꾸기`}
      </Button>
      <ConfirmDialog
        open={confirmOpen}
        title={`팀 미정 ${count}개를 ${withRo(shown)} 바꿀까요?`}
        message={match ? undefined : `'${shown}' 팀을 새로 만들어요.`}
        confirmLabel="바꾸기"
        busy={busy}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void move()}
      />
    </section>
  );
}

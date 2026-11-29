import { TeamIcon } from '../../../components/ui/TeamIcon';
import type { MatchTeamFilter } from '../../../domain/statisticsFilters';
import type { Team } from '../../../domain/types';
import '../statistics.css';

interface MatchFiltersProps {
  teams: readonly Team[];
  matchTeam: MatchTeamFilter;
  onChange: (matchTeam: MatchTeamFilter) => void;
}

/** 경기 성적을 볼 내 팀 선택 (팀이 하나면 보이지 않는다) */
export function MatchFilters({ teams, matchTeam, onChange }: MatchFiltersProps) {
  if (teams.length < 2) return null;
  return (
    <div className="filter-scroll" role="radiogroup" aria-label="내 팀">
      <button type="button" role="radio" className="chip chip--small" aria-checked={matchTeam === 'all'} onClick={() => onChange('all')}>
        <span className="chip-text">전체</span>
      </button>
      {teams.map((team) => (
        <button key={team.id} type="button" role="radio" className="chip chip--small" aria-checked={matchTeam === team.id} onClick={() => onChange(team.id)}>
          <TeamIcon icon={team.icon} color={team.color} size={20} badge className="chip-icon" />
          <span className="chip-text">{team.name}</span>
        </button>
      ))}
    </div>
  );
}

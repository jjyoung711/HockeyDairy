import { TeamIcon } from '../../../components/ui/TeamIcon';
import type { Team } from '../../../domain/types';
import '../calendar.css';

/** '팀 정보'를 누르면 펼쳐지는 아이콘 + 팀 이름 목록 (달력 칸에는 아이콘만 보이므로) */
export function TeamLegend({ teams }: { teams: readonly Team[] }) {
  return (
    <ul className="team-legend" id="team-legend" aria-label="팀 정보" data-testid="team-legend">
      {teams.map((team) => (
        <li key={team.id} className="team-legend-item">
          <TeamIcon icon={team.icon} color={team.color} size={16} />
          <span>{team.name}</span>
        </li>
      ))}
    </ul>
  );
}

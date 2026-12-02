import { TeamIcon } from '../../../components/ui/TeamIcon';
import { cx } from '../../../components/ui/cx';
import type { Team, TeamId } from '../../../domain/types';
import '../calendar.css';

interface TeamLegendProps {
  teams: readonly Team[];
  /** 달력에 이 팀만 보이는 중 (null이면 모두) */
  selected: TeamId | null;
  /** 팀 이름을 누르면 그 팀만, 한 번 더 누르면 다시 모두 */
  onSelect: (teamId: TeamId | null) => void;
}

/** '팀 정보'를 누르면 펼쳐지는 아이콘 + 팀 이름 목록. 이름을 누르면 달력에 그 팀 기록만 보인다 */
export function TeamLegend({ teams, selected, onSelect }: TeamLegendProps) {
  return (
    <ul className={cx('team-legend', selected !== null && 'is-filtered')} id="team-legend" aria-label="팀 정보" data-testid="team-legend">
      {teams.map((team) => {
        const on = selected === team.id;
        return (
          <li key={team.id} className="team-legend-item">
            <button type="button" className={cx('team-legend-button', on && 'is-on')} aria-pressed={on} onClick={() => onSelect(on ? null : team.id)}>
              <TeamIcon icon={team.icon} color={team.color} size={16} />
              <span>{team.name}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

import { TeamIcon } from '../../../components/ui/TeamIcon';
import { Icon } from '../../../components/ui/Icon';
import type { Team } from '../../../domain/types';
import { formatHoursMinutes } from '../../../utils/formatDuration';
import '../teams.css';

interface TeamListItemProps {
  team: Team;
  recordCount: number;
  onSelect: () => void;
}

/** 팀 관리 목록의 한 행: 아이콘·이름·기본 시간·활성 상태 */
export function TeamListItem({ team, recordCount, onSelect }: TeamListItemProps) {
  return (
    <li>
      <button type="button" className="team-row" onClick={onSelect}>
        <span className="team-row-icon">
          <TeamIcon icon={team.icon} color={team.color} size={24} />
        </span>
        <span className="team-row-main">
          <span className="team-row-name">
            <span>{team.name}</span>
          </span>
          <span className="team-row-meta">
            {formatHoursMinutes(team.defaultMinutes)} · {recordCount}회
          </span>
        </span>
        <Icon name="chevron-right" size={20} className="menu-chevron" />
      </button>
    </li>
  );
}

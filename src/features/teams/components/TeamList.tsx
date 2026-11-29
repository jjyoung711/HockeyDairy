import { TeamIcon } from '../../../components/ui/TeamIcon';
import type { TeamIconId } from '../../../domain/teamIcons';
import { Icon } from '../../../components/ui/Icon';
import { cx } from '../../../components/ui/cx';
import { formatHoursMinutes } from '../../../utils/formatDuration';
import '../teams.css';

export interface TeamListEntry {
  id: string;
  name: string;
  color: string;
  icon: TeamIconId;
  defaultMinutes: number;
}

interface TeamListProps {
  teams: readonly TeamListEntry[];
  editingId?: string | null;
  onEdit?: (id: string) => void;
  onRemove?: (id: string) => void;
}

/** 전달받은 팀 목록을 보여주고 편집·제거 이벤트만 상위로 알린다. */
export function TeamList({ teams, editingId, onEdit, onRemove }: TeamListProps) {
  return (
    <ul className="team-list" aria-label="등록한 팀">
      {teams.map((team) => (
        <li key={team.id} className={cx('team-list-item', editingId === team.id && 'is-editing')}>
          <TeamIcon icon={team.icon} color={team.color} size={20} />
          <button type="button" className="team-list-main" onClick={() => onEdit?.(team.id)} aria-label={`${team.name} 수정`}>
            <span className="team-name">{team.name}</span>
            <span className="team-meta">{formatHoursMinutes(team.defaultMinutes)}</span>
          </button>
          {onRemove ? (
            <button type="button" className="icon-btn" aria-label={`${team.name} 삭제`} onClick={() => onRemove(team.id)}>
              <Icon name="close" size={20} />
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

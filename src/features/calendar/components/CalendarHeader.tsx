import { Icon } from '../../../components/ui/Icon';
import { cx } from '../../../components/ui/cx';
import '../calendar.css';

interface CalendarHeaderProps {
  userName: string;
  onOpenSettings: () => void;
  teamsOpen: boolean;
  onToggleTeams: () => void;
}

/** "○○○님의 하키 기록"과 설정 버튼 */
export function CalendarHeader({ userName, onOpenSettings, teamsOpen, onToggleTeams }: CalendarHeaderProps) {
  return (
    <header className="cal-header">
      <h1 className="cal-title" aria-label={`${userName}님의 하키 기록`}>
        <span className="cal-title-name" aria-hidden="true">
          {userName}
        </span>
        <span className="cal-title-rest" aria-hidden="true">
          님의 하키 기록
        </span>
      </h1>
      <span className="cal-header-actions">
        <button
          type="button"
          className={cx('icon-btn', teamsOpen && 'is-on')}
          aria-label="팀 정보"
          aria-expanded={teamsOpen}
          aria-controls="team-legend"
          onClick={onToggleTeams}
        >
          <Icon name="team" />
        </button>
        <button type="button" className="icon-btn" aria-label="설정" onClick={onOpenSettings}>
          <Icon name="settings" />
        </button>
      </span>
    </header>
  );
}

import { useNavigate } from 'react-router';
import { Icon } from '../components/ui/Icon';
import { PageHeader } from '../components/ui/PageHeader';
import { SettingsMenuItem } from '../components/ui/SettingsMenuItem';
import { TeamIcon } from '../components/ui/TeamIcon';
import { useToast } from '../components/ui/Toast';
import { ProfileNameDialog } from '../features/profile/components/ProfileNameDialog';
import { InstallGuideSheet } from '../features/install/InstallGuideSheet';
import { tryInstall, useInstallState } from '../app/pwa';
import { routeBuilders } from '../routing/routeBuilders';
import { useSettingsRoute } from '../routing/usePageRoute';
import { useNavigateUp } from '../routing/useNavigateUp';
import { useRouteModal } from '../routing/useRouteModal';
import { useHockeyData } from '../state/useHockeyData';

/** 설정: 메뉴 구성과 화면 이동. 이름 수정은 /settings?panel=profile 모달. */
export function SettingsPage() {
  const route = useSettingsRoute();
  const { data, actions } = useHockeyData();
  const navigate = useNavigate();
  const goUp = useNavigateUp();
  const modal = useRouteModal('settings');
  const toast = useToast();
  const install = useInstallState();
  const activeTeams = data.teams.filter((team) => team.active);
  const backToCalendar = () => goUp(routeBuilders.home());

  return (
    <div className="page" data-testid="settings-page">
      <PageHeader title="설정" backLabel="달력" onBack={backToCalendar} />
      {/* 이름을 누르면 바로 고친다: 연필이 '수정할 수 있음'을 알린다 */}
      <button type="button" className="settings-profile" aria-label={`이름 수정, 지금 이름 ${data.user.name}`} onClick={() => modal.open(routeBuilders.settings('profile'))}>
        <span className="settings-name">{data.user.name}</span>
        <span className="settings-edit" aria-hidden="true">
          <Icon name="pencil" size={18} />
        </span>
      </button>
      <ul className="menu">
        {install.offer ? (
          <SettingsMenuItem
            icon="phone"
            label="홈 화면에 추가"
            onSelect={() => {
              void tryInstall().then((shown) => {
                if (!shown) modal.open(routeBuilders.settings('install'));
              });
            }}
          />
        ) : null}
        <SettingsMenuItem
          icon="team"
          label="팀"
          value={
            <span className="menu-team-icons" aria-label={`활동 중인 팀 ${activeTeams.length}개`}>
              {activeTeams.slice(0, 4).map((team) => (
                <TeamIcon key={team.id} icon={team.icon} color={team.color} size={18} />
              ))}
              {activeTeams.length > 4 ? <small>+{activeTeams.length - 4}</small> : null}
            </span>
          }
          onSelect={() => navigate(routeBuilders.teams())}
        />
        <SettingsMenuItem icon="clipboard" label="이전 기록 복원" onSelect={() => navigate(routeBuilders.importRecords())} />
        <SettingsMenuItem icon="download" label="백업·복원" onSelect={() => navigate(routeBuilders.data())} />
      </ul>
      {route.modal === 'install' ? <InstallGuideSheet onClose={() => modal.close(routeBuilders.settings())} /> : null}
      {route.modal === 'profile' ? (
        <ProfileNameDialog
          currentName={data.user.name}
          onSave={actions.updateUserName}
          onSaved={() => {
            toast.show('이름을 바꿨어요.');
            modal.close(routeBuilders.settings());
          }}
          onClose={() => modal.close(routeBuilders.settings())}
        />
      ) : null}
    </div>
  );
}

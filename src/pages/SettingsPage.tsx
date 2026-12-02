import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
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
import { readFeed, writeFeed } from '../features/import/utils/calendarFeed';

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
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  /** 처음부터 다시: 이름·팀·기록을 모두 지우고 처음 등록 화면으로 */
  const resetAll = async () => {
    setResetting(true);
    const result = await actions.resetAllData();
    setResetting(false);
    setResetOpen(false);
    if (!result.ok) {
      toast.show(result.error, { tone: 'error' });
      return;
    }
    try {
      // 성장 카드가 본 경험치, 붙여 넣다 만 복원 글도 지운다
      window.localStorage.removeItem('hockey-journal:growth-seen-xp');
      window.sessionStorage.removeItem('hockey-journal:import-draft');
      writeFeed(null);
    } catch {
      /* 못 지워도 괜찮다 */
    }
    navigate(routeBuilders.onboardingName(), { replace: true });
  };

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
        <SettingsMenuItem
          icon="calendar"
          label="캘린더 연결"
          value={(() => {
            const feed = readFeed();
            if (!feed) return undefined;
            const missed = feed.missed?.length ?? 0;
            return missed > 0 ? <span className="menu-value-missed">빠진 일정 {missed}</span> : <span className="menu-value-on">연결됨</span>;
          })()}
          onSelect={() => navigate(routeBuilders.calendarSync())}
        />
        <SettingsMenuItem icon="clipboard" label="이전 기록 복원" onSelect={() => navigate(routeBuilders.importRecords())} />
        <SettingsMenuItem icon="download" label="내보내기" onSelect={() => navigate(routeBuilders.data())} />
        <SettingsMenuItem icon="trash" label="처음부터 다시" tone="danger" onSelect={() => setResetOpen(true)} />
      </ul>
      <ConfirmDialog
        open={resetOpen}
        title="모두 지우고 처음부터 할까요?"
        message={`이름·팀 ${data.teams.length}개·기록 ${data.records.length}개가 모두 지워지고 처음 등록 화면으로 돌아가요. 되돌릴 수 없어요.`}
        confirmLabel="모두 지우기"
        tone="danger"
        busy={resetting}
        onCancel={() => setResetOpen(false)}
        onConfirm={resetAll}
      />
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

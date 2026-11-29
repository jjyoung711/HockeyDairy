import { useCallback, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../components/ui/Button';
import { Icon } from '../components/ui/Icon';
import { PageHeader } from '../components/ui/PageHeader';
import { useToast } from '../components/ui/Toast';
import { nextTeamColor } from '../domain/teamColors';
import { nextTeamIcon } from '../domain/teamIcons';
import { TeamEditorSheet } from '../features/teams/components/TeamEditorSheet';
import { TeamListItem } from '../features/teams/components/TeamListItem';
import { routeBuilders } from '../routing/routeBuilders';
import { describeRouteIssues, type RouteIssue } from '../routing/routeState';
import { useNavigateUp } from '../routing/useNavigateUp';
import { useTeamsRoute } from '../routing/usePageRoute';
import { useRouteModal } from '../routing/useRouteModal';
import { countRecordsByTeam, selectActiveTeams, selectHiddenTeams, selectTeamById } from '../state/selectors';
import { useHockeyData } from '../state/useHockeyData';
import { RESERVED_NEW_ID } from '../utils/id';

/** 팀 관리: 활성 팀·숨긴 팀 목록과 편집 대상(URL의 teamId) 관리 */
export function TeamManagementPage() {
  const toast = useToast();
  const onIssue = useCallback(
    (issues: RouteIssue[]) => {
      const message = describeRouteIssues(issues);
      if (message) toast.show(message);
    },
    [toast],
  );
  const route = useTeamsRoute(onIssue);
  const { data, status, actions } = useHockeyData();
  const navigate = useNavigate();
  const goUp = useNavigateUp();
  const modal = useRouteModal('teams');

  const counts = useMemo(() => countRecordsByTeam(data), [data]);
  const activeTeams = selectActiveTeams(data);
  const hiddenTeams = selectHiddenTeams(data);
  const editingId = route.modal.panel === 'team' ? route.modal.teamId : null;
  const editingTeam = editingId && editingId !== RESERVED_NEW_ID ? selectTeamById(data, editingId) : undefined;
  const missingTeam = status === 'ready' && editingId !== null && editingId !== RESERVED_NEW_ID && !editingTeam;

  useEffect(() => {
    if (!missingTeam) return;
    toast.show('팀을 찾을 수 없어요.', { tone: 'error' });
    navigate(routeBuilders.teams(), { replace: true });
  }, [missingTeam, navigate, toast]);

  const close = () => modal.close(routeBuilders.teams());
  const openNew = () => modal.open(routeBuilders.teams(RESERVED_NEW_ID));

  return (
    <div className="page" data-testid="teams-page">
      <PageHeader title="팀" backLabel="설정" onBack={() => goUp(routeBuilders.settings())} />
      <section aria-label="활동 중인 팀">
        <ul className="team-rows">
          {activeTeams.map((team) => (
            <TeamListItem key={team.id} team={team} recordCount={counts.get(team.id) ?? 0} onSelect={() => modal.open(routeBuilders.teams(team.id))} />
          ))}
        </ul>
        <div className="section" style={{ marginTop: 12 }}>
          <Button block variant="secondary" icon={<Icon name="plus" size={20} />} onClick={openNew}>
            팀 추가
          </Button>
        </div>
      </section>
      {hiddenTeams.length > 0 ? (
        <section className="section" aria-labelledby="hidden-teams-title">
          <h2 className="section-title" id="hidden-teams-title">
            숨긴 팀
          </h2>
          <ul className="team-rows team-rows--hidden">
            {hiddenTeams.map((team) => (
              <TeamListItem key={team.id} team={team} recordCount={counts.get(team.id) ?? 0} onSelect={() => modal.open(routeBuilders.teams(team.id))} />
            ))}
          </ul>
        </section>
      ) : null}

      {editingId === RESERVED_NEW_ID ? (
        <TeamEditorSheet
          key="new"
          mode={{ kind: 'new', suggestedColor: nextTeamColor(data.teams.map((team) => team.color)), suggestedIcon: nextTeamIcon(data.teams.map((team) => team.icon)) }}
          otherTeamNames={data.teams.map((team) => team.name)}
          canDeactivate
          onSave={(value) => actions.addTeam({ name: value.name, color: value.color, icon: value.icon, defaultMinutes: value.defaultMinutes })}
          onSaved={() => {
            toast.show('팀을 추가했어요.');
            close();
          }}
          onClose={close}
        />
      ) : null}
      {editingTeam ? (
        <TeamEditorSheet
          key={editingTeam.id}
          mode={{ kind: 'edit', team: editingTeam, recordCount: counts.get(editingTeam.id) ?? 0 }}
          otherTeamNames={data.teams.filter((team) => team.id !== editingTeam.id).map((team) => team.name)}
          canDeactivate={!editingTeam.active || activeTeams.length > 1}
          onSave={(value) => actions.updateTeam(editingTeam.id, value)}
          onSaved={() => {
            toast.show('팀 정보를 저장했어요.');
            close();
          }}
          onClose={close}
        />
      ) : null}
    </div>
  );
}

import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { Button } from '../../components/ui/Button';
import { StepDots } from '../../components/ui/StepDots';
import { Icon } from '../../components/ui/Icon';
import { nextTeamColor } from '../../domain/teamColors';
import { nextTeamIcon } from '../../domain/teamIcons';
import { useOnboarding } from '../../features/onboarding/hooks/useOnboarding';
import { TeamForm } from '../../features/teams/components/TeamForm';
import { TeamList } from '../../features/teams/components/TeamList';
import { DEFAULT_TEAM_MINUTES, type TeamFormErrors, type TeamFormValue } from '../../features/teams/utils/teamValidation';
import { routeBuilders } from '../../routing/routeBuilders';
import { useOnboardingRoute } from '../../routing/usePageRoute';
import { normalizeName } from '../../utils/text';

function emptyForm(teams: readonly { color: string; icon: string }[]): TeamFormValue {
  return { name: '', color: nextTeamColor(teams.map((team) => team.color)), icon: nextTeamIcon(teams.map((team) => team.icon)), defaultMinutes: DEFAULT_TEAM_MINUTES };
}

/** 최초 팀 등록: 여러 팀의 초안을 관리하고, 시작하기를 누르면 이름·팀·등록 완료를 한 번에 저장한다. */
export function TeamOnboardingPage() {
  const onboarding = useOnboarding();
  const { returnTo } = useOnboardingRoute('teams');
  const navigate = useNavigate();
  const teams = onboarding.draft.teams;
  const [form, setForm] = useState<TeamFormValue>(() => emptyForm(teams));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [errors, setErrors] = useState<TeamFormErrors>({});
  const [startError, setStartError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  // 이름 단계를 건너뛰고 들어오면 이름 등록으로 보낸다.
  if (!onboarding.draft.name) return <Navigate to={routeBuilders.onboardingName(returnTo)} replace />;

  const hasTypedTeam = normalizeName(form.name).length > 0;
  const canStart = teams.length > 0 || hasTypedTeam;

  /** 입력 중인 팀을 목록에 반영. 성공하면 다음 팀을 위해 폼을 비운다. */
  const commitForm = (): boolean => {
    const result = editingId ? onboarding.updateTeam(editingId, form) : onboarding.addTeam(form);
    if (!result.ok) {
      setErrors(result.errors);
      return false;
    }
    setErrors({});
    setEditingId(null);
    const used = editingId ? teams.map((team) => (team.draftId === editingId ? result.team : team)) : [...teams, result.team];
    setForm(emptyForm(used));
    return true;
  };

  const start = async () => {
    if (starting) return;
    setStartError(null);
    if (hasTypedTeam && !commitForm()) return;
    if (onboarding.draft.teams.length === 0 && !hasTypedTeam) {
      setStartError('팀을 하나 이상 등록해주세요.');
      return;
    }
    setStarting(true);
    const result = await onboarding.complete();
    if (!result.ok) {
      setStarting(false);
      setStartError(result.error);
    }
    // 성공하면 OnboardingGuard가 returnTo 또는 달력으로 보낸다.
  };

  return (
    <div className="page onboarding-page" data-testid="onboarding-teams">
      <div className="onboarding-top">
        <button type="button" className="page-header-back" aria-label="이름으로 돌아가기" onClick={() => navigate(routeBuilders.onboardingName(returnTo))}>
          <Icon name="chevron-left" />
        </button>
        <StepDots current={2} total={2} />
      </div>
      <h1 className="onboarding-title">어느 팀에서 뛰나요?</h1>

      <div className="onboarding-card">
        <TeamForm
          value={form}
          onChange={(value) => {
            setForm(value);
            if (errors.name || errors.defaultMinutes) setErrors({});
          }}
          errors={errors}
          idPrefix="onboarding-team"
          takenNames={teams.filter((team) => team.draftId !== editingId).map((team) => team.name)}
          onNameEnter={() => {
            commitForm();
          }}
        />
        <div className="onboarding-card-actions">
          {editingId ? (
            <Button
              variant="ghost"
              onClick={() => {
                setEditingId(null);
                setErrors({});
                setForm(emptyForm(teams));
              }}
            >
              취소
            </Button>
          ) : null}
          <Button variant="secondary" icon={<Icon name={editingId ? 'check' : 'plus'} size={20} />} onClick={() => commitForm()}>
            {editingId ? '수정 완료' : '팀 추가'}
          </Button>
        </div>
      </div>

      {teams.length > 0 ? (
        <section className="section" aria-labelledby="onboarding-team-list-title">
          <h2 className="section-title" id="onboarding-team-list-title">
            등록한 팀 {teams.length}개
          </h2>
          <TeamList
            teams={teams.map((team) => ({ id: team.draftId, name: team.name, color: team.color, icon: team.icon, defaultMinutes: team.defaultMinutes }))}
            editingId={editingId}
            onEdit={(id) => {
              const team = teams.find((item) => item.draftId === id);
              if (!team) return;
              setEditingId(id);
              setErrors({});
              setForm({ name: team.name, color: team.color, icon: team.icon, defaultMinutes: team.defaultMinutes });
            }}
            onRemove={(id) => {
              onboarding.removeTeam(id);
              if (editingId === id) {
                setEditingId(null);
                setForm(emptyForm(teams.filter((team) => team.draftId !== id)));
              }
            }}
          />
        </section>
      ) : null}

      <div className="sticky-actions">
        {startError ? (
          <p className="field-error" role="alert" style={{ marginBottom: 10 }}>
            {startError}
          </p>
        ) : null}
        <Button block onClick={start} disabled={!canStart} busy={starting}>
          시작하기
        </Button>
      </div>
    </div>
  );
}

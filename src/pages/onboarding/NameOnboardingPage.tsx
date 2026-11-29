import { Link, useNavigate } from 'react-router';
import appIcon from '../../assets/app-icon.png';
import { Icon } from '../../components/ui/Icon';
import { StepDots } from '../../components/ui/StepDots';
import { NameForm } from '../../features/profile/components/NameForm';
import { useOnboarding } from '../../features/onboarding/hooks/useOnboarding';
import { routeBuilders } from '../../routing/routeBuilders';
import { useOnboardingRoute } from '../../routing/usePageRoute';

/** 최초 이름 등록. 이 단계에서는 등록을 완료 처리하지 않고 초안에만 담는다. */
export function NameOnboardingPage() {
  const onboarding = useOnboarding();
  const { returnTo } = useOnboardingRoute('name');
  const navigate = useNavigate();

  return (
    <div className="page onboarding-page" data-testid="onboarding-name">
      <div className="onboarding-top">
        <img className="app-icon" src={appIcon} alt="하키 일지" width={44} height={44} />
        <StepDots current={1} total={2} />
      </div>
      <h1 className="onboarding-title">이름을 알려주세요</h1>
      <NameForm
        initialName={onboarding.draft.name}
        submitLabel="다음"
        hideLabel
        autoFocus
        onSubmit={(name) => {
          onboarding.setName(name);
          navigate(routeBuilders.onboardingTeams(returnTo));
        }}
      />
      <div className="onboarding-links">
        <Link className="link-btn link-btn--icon" to={routeBuilders.data()}>
          <Icon name="upload" size={16} />
          백업으로 복원
        </Link>
      </div>
    </div>
  );
}

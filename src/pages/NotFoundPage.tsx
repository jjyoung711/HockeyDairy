import { useNavigate } from 'react-router';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { routeBuilders } from '../routing/routeBuilders';
import { currentMonthKey } from '../utils/localDate';

export function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <div className="page not-found" data-testid="not-found">
      <EmptyState
        icon="info"
        title="페이지를 찾을 수 없어요"
        description="주소가 바뀌었거나 없는 화면이에요."
        action={<Button onClick={() => navigate(routeBuilders.calendarMonth(currentMonthKey()), { replace: true })}>달력으로 이동</Button>}
      />
    </div>
  );
}

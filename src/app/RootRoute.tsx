import { useEffect, useRef } from 'react';
import { Outlet } from 'react-router';
import { useToast } from '../components/ui/Toast';
import { AppLayout } from '../layouts/AppLayout';
import { useNavigationLedgerTracker } from '../routing/useNavigationLedger';
import { useHockeyData } from '../state/useHockeyData';
import { OnboardingGuard } from './OnboardingGuard';

/** 모든 페이지를 감싸는 루트: 이동 이력 추적 + 공통 틀 + 최초 등록 가드 */
export function RootRoute() {
  useNavigationLedgerTracker();
  const { status, loadNotice, dismissLoadNotice, storagePersistent } = useHockeyData();
  const toast = useToast();
  const warnedRef = useRef(false);

  useEffect(() => {
    if (!loadNotice) return;
    toast.show(loadNotice, { tone: 'error' });
    dismissLoadNotice();
  }, [loadNotice, dismissLoadNotice, toast]);

  useEffect(() => {
    if (status !== 'ready' || storagePersistent || warnedRef.current) return;
    warnedRef.current = true;
    toast.show('이 브라우저에서는 기록이 저장되지 않을 수 있어요. 백업을 이용해주세요.', { tone: 'error' });
  }, [status, storagePersistent, toast]);

  return (
    <AppLayout>
      <OnboardingGuard>
        <Outlet />
      </OnboardingGuard>
    </AppLayout>
  );
}

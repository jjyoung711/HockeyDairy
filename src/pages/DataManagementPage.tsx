import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Icon } from '../components/ui/Icon';
import { PageHeader } from '../components/ui/PageHeader';
import { useToast } from '../components/ui/Toast';
import { BackupExportPanel } from '../features/backup/components/BackupExportPanel';
import { BackupImportPanel } from '../features/backup/components/BackupImportPanel';
import type { ParsedBackup } from '../features/backup/services/backupService';
import { routeBuilders } from '../routing/routeBuilders';
import { useNavigateUp } from '../routing/useNavigateUp';
import { useParamlessRoute } from '../routing/usePageRoute';
import { useHockeyData } from '../state/useHockeyData';
import { writeFeed } from '../features/import/utils/calendarFeed';

type ConfirmKind = 'restore' | 'reset' | null;

/** 데이터 백업·복원 화면과 확인창 조합. 복원은 검증·확인을 모두 마친 뒤 공통 교체 액션으로만 한다. */
export function DataManagementPage() {
  useParamlessRoute(routeBuilders.data());
  const { data, storagePersistent, actions } = useHockeyData();
  const toast = useToast();
  const navigate = useNavigate();
  const goUp = useNavigateUp();
  const [pending, setPending] = useState<ParsedBackup | null>(null);
  const [confirm, setConfirm] = useState<ConfirmKind>(null);
  const [busy, setBusy] = useState(false);

  const restore = async () => {
    if (!pending) return;
    setBusy(true);
    const wasOnboarded = data.onboarded;
    const result = await actions.replaceAllData(pending.data);
    setBusy(false);
    setConfirm(null);
    if (!result.ok) {
      toast.show(result.error, { tone: 'error' });
      return;
    }
    toast.show('백업으로 복원했어요.');
    const restoredOnboarded = pending.data.onboarded;
    setPending(null);
    if (!wasOnboarded && restoredOnboarded) navigate(routeBuilders.home(), { replace: true });
  };

  const resetAll = async () => {
    setBusy(true);
    const result = await actions.resetAllData();
    setBusy(false);
    setConfirm(null);
    if (!result.ok) {
      toast.show(result.error, { tone: 'error' });
      return;
    }
    writeFeed(null);
    navigate(routeBuilders.onboardingName(), { replace: true });
  };

  return (
    <div className="page" data-testid="data-page">
      <PageHeader
        title="백업·복원"
        backLabel={data.onboarded ? '설정' : '처음으로'}
        onBack={() => goUp(data.onboarded ? routeBuilders.settings() : routeBuilders.onboardingName())}
      />
      <p className="notice" data-testid="storage-notice">
        <Icon name="info" size={20} />
        <span>기록은 이 기기에만 저장돼요. 기기를 바꾸기 전에 백업하세요.</span>
      </p>
      {!storagePersistent ? (
        <p className="notice notice--warning section">
          <Icon name="alert" size={20} />
          <span>이 브라우저에서는 저장 공간을 쓸 수 없어 새로고침하면 기록이 사라질 수 있어요.</span>
        </p>
      ) : null}

      <div className="stack-16 section">
        <BackupExportPanel data={data} />
        <BackupImportPanel
          onRestoreRequest={(backup) => {
            setPending(backup);
            setConfirm('restore');
          }}
        />
      </div>

      {data.onboarded ? (
        <div className="section">
          <Button block variant="danger-ghost" icon={<Icon name="trash" size={20} />} onClick={() => setConfirm('reset')}>
            모든 데이터 지우기
          </Button>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirm === 'restore'}
        title="백업으로 복원할까요?"
        message={`지금 데이터(팀 ${data.teams.length}개 · 기록 ${data.records.length}개)가\n백업 내용(팀 ${pending?.summary.teamCount ?? 0}개 · 기록 ${pending?.summary.recordCount ?? 0}개)으로 바뀌어요.`}
        confirmLabel="복원"
        tone="danger"
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={restore}
      />
      <ConfirmDialog
        open={confirm === 'reset'}
        title="모든 데이터를 지울까요?"
        message="이름·팀·기록이 모두 지워지고 처음 등록 화면으로 돌아가요. 되돌릴 수 없으니 먼저 백업해주세요."
        confirmLabel="모두 지우기"
        tone="danger"
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={resetAll}
      />
    </div>
  );
}

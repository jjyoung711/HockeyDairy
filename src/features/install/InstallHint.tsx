import { useState } from 'react';
import { Icon } from '../../components/ui/Icon';
import { tryInstall, useInstallState } from '../../app/pwa';
import { preferences } from '../../services/preferences';
import { InstallGuideSheet } from './InstallGuideSheet';
import './install.css';

/** 달력 위 작은 알림: 아직 홈 화면에 없을 때만, 닫으면 다시 안 보인다 (설정에는 계속 있음) */
export function InstallHint() {
  const install = useInstallState();
  const [dismissed, setDismissed] = useState(() => preferences.isInstallHintDismissed());
  const [guide, setGuide] = useState(false);
  if (!install.offer || dismissed) return null;
  return (
    <div className="install-hint" data-testid="install-hint">
      <img src="./icons/icon-192-v2.png" alt="" width={32} height={32} />
      <button
        type="button"
        className="install-hint-main"
        onClick={() => {
          void tryInstall().then((shown) => {
            if (!shown) setGuide(true);
          });
        }}
      >
        홈 화면에 추가
      </button>
      <button
        type="button"
        className="install-hint-close"
        aria-label="알림 닫기"
        onClick={() => {
          preferences.dismissInstallHint();
          setDismissed(true);
        }}
      >
        <Icon name="close" size={16} />
      </button>
      {/* 달력 위에서 바로 안내 (닫으면 그대로 달력) */}
      {guide ? <InstallGuideSheet onClose={() => setGuide(false)} /> : null}
    </div>
  );
}

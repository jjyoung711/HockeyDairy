import { useState } from 'react';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { Button } from '../../components/ui/Button';
import { Icon, type IconName } from '../../components/ui/Icon';
import { browserKind, openInRealBrowser } from '../../app/pwa';
import './install.css';

/**
 * 설치 창을 바로 띄울 수 없을 때의 안내.
 * - 카카오톡 등 앱 안 브라우저: 홈 화면 추가가 없으므로 사파리·크롬으로 다시 열기
 * - 아이폰: 애플이 버튼 한 번 설치를 막아 두어서 공유 → 홈 화면에 추가 (두 번 누르기)
 * - 안드로이드: 브라우저 메뉴 → 홈 화면에 추가
 */
export function InstallGuideSheet({ onClose }: { onClose: () => void }) {
  const kind = browserKind();
  const [copied, setCopied] = useState(false);
  const inApp = kind === 'kakao' || kind === 'inapp';
  const ios = kind === 'ios-safari' || kind === 'ios-other' || (inApp && /iPhone|iPad/.test(navigator.userAgent));

  const steps: { icon: IconName; text: string }[] = inApp
    ? []
    : kind === 'ios-safari'
      ? [
          { icon: 'share', text: '아래쪽 공유 버튼' },
          { icon: 'plus-square', text: '홈 화면에 추가' },
        ]
      : kind === 'ios-other'
        ? [
            { icon: 'share', text: '주소창 옆 공유 버튼' },
            { icon: 'plus-square', text: '홈 화면에 추가' },
          ]
        : kind === 'samsung'
          ? [
              { icon: 'more', text: '아래쪽 메뉴(≡)' },
              { icon: 'plus-square', text: '현재 페이지 추가 → 홈 화면' },
            ]
          : [
              { icon: 'more', text: '오른쪽 위 메뉴(⋮)' },
              { icon: 'plus-square', text: '홈 화면에 추가 · 앱 설치' },
            ];

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href.split('#')[0] ?? window.location.href);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <BottomSheet open title="홈 화면에 추가" onDismiss={onClose} testId="install-sheet">
      <div className="install-app">
        <img src="./icons/icon-192-v2.png" alt="" width={64} height={64} />
        <span>하키 일지</span>
      </div>
      {inApp ? (
        <div className="install-inapp" data-testid="install-inapp">
          <p className="install-inapp-text">
            {kind === 'kakao' ? '카카오톡' : '이 앱'} 안에서는 홈 화면에 추가할 수 없어요.
            <br />
            {ios ? '사파리' : '크롬'}에서 열어 주세요.
          </p>
          {kind === 'kakao' || !ios ? (
            <Button block onClick={() => openInRealBrowser()}>
              {ios ? '사파리' : '크롬'}로 열기
            </Button>
          ) : null}
          <button type="button" className="text-btn install-copy" onClick={() => void copyLink()}>
            {copied ? '주소를 복사했어요. 사파리 주소창에 붙여 넣으세요' : '주소 복사'}
          </button>
        </div>
      ) : (
        <ol className="install-steps">
          {steps.map((step, index) => (
            <li key={step.icon}>
              <span className="install-step-no">{index + 1}</span>
              <span className="install-step-icon">
                <Icon name={step.icon} size={22} strokeWidth={step.icon === 'more' ? 3.2 : 1.8} />
              </span>
              <span className="install-step-text">{step.text}</span>
            </li>
          ))}
        </ol>
      )}
      <p className="install-note">홈 화면에서 열면 인터넷이 없어도 열리고 기록이 더 안전하게 남아요.</p>
    </BottomSheet>
  );
}

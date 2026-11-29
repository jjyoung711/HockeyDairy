import { useEffect, useState } from 'react';
import { SplashArt } from '../components/branding/SplashArt';
import { useSplashCompletion } from '../app/OnboardingGuard';

/** 그림이 뜬 뒤 시작 화면을 보여주는 시간 */
const SPLASH_MS = 1000;
/** 그림을 불러오지 못해도 이 시간이 지나면 다음 화면으로 */
const SPLASH_MAX_WAIT_MS = 2500;

/** 시작 화면: 선수와 '나의 하키일지' 글씨가 모이는 그림을 1초 보여준다. 다음 화면 판정은 OnboardingGuard가 한다. */
export function SplashPage() {
  const finishSplash = useSplashCompletion();
  const [artReady, setArtReady] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(finishSplash, artReady ? SPLASH_MS : SPLASH_MAX_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [artReady, finishSplash]);

  return (
    <div className="splash" data-testid="splash">
      <SplashArt onReady={() => setArtReady(true)} />
    </div>
  );
}

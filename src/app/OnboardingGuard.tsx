import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import type { AppData } from '../domain/types';
import { useHockeyData } from '../state/useHockeyData';
import { APP_PATHS, isOnboardingPath, requiresOnboarding } from '../routing/appPaths';
import { hrefFromLocation } from '../routing/internalHref';
import type { InternalHref } from '../routing/navigationTypes';
import { routeBuilders } from '../routing/routeBuilders';
import { parseOnboardingSearch, sanitizeReturnTo } from '../routing/routeState';

/**
 * 최초 등록 완료 여부를 확인해 필요한 화면으로 보낸다. (모두 replace)
 * - 저장 데이터 읽기가 끝나기 전에는 아무 판단도 하지 않는다. (등록 화면이 잠깐 잘못 보이지 않게)
 * - 등록 전 사용자가 기록 URL로 들어오면 내부 경로를 returnTo로 보존해 등록 화면으로 보낸다.
 * - 등록을 마치면 returnTo(검증된 내부 경로) 또는 달력으로 보낸다.
 */

const SplashCompletionContext = createContext<() => void>(() => undefined);

/** SplashPage가 짧은 전환을 마쳤음을 알린다. 다음 화면 판정은 가드가 한다. */
export function useSplashCompletion(): () => void {
  return useContext(SplashCompletionContext);
}

function entryHref(data: AppData): InternalHref {
  return data.onboarded ? routeBuilders.home() : routeBuilders.onboardingName();
}

export function OnboardingGuard({ children }: { children: ReactNode }) {
  const { status, data } = useHockeyData();
  const location = useLocation();
  const [splashDone, setSplashDone] = useState(false);
  const finishSplash = useCallback(() => setSplashDone(true), []);
  const pathname = location.pathname;

  if (pathname === APP_PATHS.splash) {
    return (
      <SplashCompletionContext.Provider value={finishSplash}>
        {children}
        {status === 'ready' && splashDone ? <Navigate to={entryHref(data)} replace /> : null}
      </SplashCompletionContext.Provider>
    );
  }

  if (status !== 'ready') return <div className="route-loading" aria-busy="true" />;

  if (!data.onboarded && requiresOnboarding(pathname)) {
    return <Navigate to={routeBuilders.onboardingName(sanitizeReturnTo(hrefFromLocation(location)))} replace />;
  }

  if (data.onboarded && isOnboardingPath(pathname)) {
    const { returnTo } = parseOnboardingSearch(location.search).state;
    return <Navigate to={returnTo ?? routeBuilders.home()} replace />;
  }

  return <>{children}</>;
}

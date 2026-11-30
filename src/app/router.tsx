import { createBrowserRouter, createHashRouter, type RouteObject } from 'react-router';
import { APP_PATHS } from '../routing/appPaths';
import { CalendarPage } from '../pages/CalendarPage';
import { DataManagementPage } from '../pages/DataManagementPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { RecordImportPage } from '../pages/RecordImportPage';
import { CalendarSyncPage } from '../pages/CalendarSyncPage';
import { SettingsPage } from '../pages/SettingsPage';
import { SplashPage } from '../pages/SplashPage';
import { StatisticsRedirectPage } from '../pages/StatisticsRedirectPage';
import { TeamManagementPage } from '../pages/TeamManagementPage';
import { NameOnboardingPage } from '../pages/onboarding/NameOnboardingPage';
import { TeamOnboardingPage } from '../pages/onboarding/TeamOnboardingPage';
import { RootRoute } from './RootRoute';

/** 경로와 페이지 연결. 날짜 목록·기록 편집·이름 수정·팀 편집은 각 페이지의 query parameter로 연다. */
const routes: RouteObject[] = [
  {
    element: <RootRoute />,
    children: [
      { path: APP_PATHS.splash, element: <SplashPage /> },
      { path: APP_PATHS.onboardingName, element: <NameOnboardingPage /> },
      { path: APP_PATHS.onboardingTeams, element: <TeamOnboardingPage /> },
      { path: APP_PATHS.calendar, element: <CalendarPage /> },
      { path: APP_PATHS.settings, element: <SettingsPage /> },
      { path: APP_PATHS.teams, element: <TeamManagementPage /> },
      { path: APP_PATHS.statistics, element: <StatisticsRedirectPage /> },
      { path: APP_PATHS.data, element: <DataManagementPage /> },
      { path: APP_PATHS.importRecords, element: <RecordImportPage /> },
      { path: APP_PATHS.calendarSync, element: <CalendarSyncPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

/** 해시 모드에서 '#/' 형태가 아니면 시작 경로로 맞춘다. */
function ensureHashPath(): void {
  if (typeof window === 'undefined' || window.location.hash.startsWith('#/')) return;
  try {
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}#/`);
  } catch {
    /* 무시 */
  }
}

function createAppRouter() {
  if (import.meta.env.VITE_ROUTER_MODE === 'hash') {
    ensureHashPath();
    return createHashRouter(routes);
  }
  return createBrowserRouter(routes);
}

export const router = createAppRouter();

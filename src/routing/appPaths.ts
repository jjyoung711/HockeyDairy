/** 앱의 페이지 경로. 경로 문자열은 이 파일과 routeBuilders에서만 다룬다. */
export const APP_PATHS = {
  splash: '/',
  onboardingName: '/onboarding/name',
  onboardingTeams: '/onboarding/teams',
  calendar: '/calendar',
  settings: '/settings',
  teams: '/settings/teams',
  statistics: '/statistics',
  data: '/settings/data',
  importRecords: '/settings/import',
  calendarSync: '/settings/calendar',
} as const;

export type AppPath = (typeof APP_PATHS)[keyof typeof APP_PATHS];

const PATH_SET: ReadonlySet<string> = new Set(Object.values(APP_PATHS));

export function isAppPath(pathname: string): pathname is AppPath {
  return PATH_SET.has(pathname);
}

export function isOnboardingPath(pathname: string): boolean {
  return pathname === APP_PATHS.onboardingName || pathname === APP_PATHS.onboardingTeams;
}

/** 최초 등록을 마친 사용자만 볼 수 있는 경로 */
export function requiresOnboarding(pathname: string): boolean {
  return (
    pathname === APP_PATHS.calendar ||
    pathname === APP_PATHS.settings ||
    pathname === APP_PATHS.teams ||
    pathname === APP_PATHS.importRecords ||
    pathname === APP_PATHS.calendarSync ||
    pathname === APP_PATHS.statistics
  );
}

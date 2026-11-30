import { currentMonthKey, type LocalDateKey, type YearMonthKey } from '../utils/localDate';
import { RESERVED_NEW_ID } from '../utils/id';
import type { InternalHref } from './navigationTypes';
import { brandInternalHref } from './internalHref';
import { APP_PATHS } from './appPaths';
import type { CalendarModalState } from './routeState';

/** 페이지·모달 URL은 모두 여기서 만든다. 화면에서 URL 문자열을 직접 이어 붙이지 않는다. */

type ParamValue = string | number | null | undefined;

function build(path: string, params: ReadonlyArray<readonly [string, ParamValue]>): InternalHref {
  const search = new URLSearchParams();
  for (const [key, value] of params) {
    if (value === null || value === undefined || value === '') continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return brandInternalHref(query ? `${path}?${query}` : path);
}

export const routeBuilders = {
  splash: () => build(APP_PATHS.splash, []),

  onboardingName: (returnTo?: InternalHref | null) => build(APP_PATHS.onboardingName, [['returnTo', returnTo]]),

  onboardingTeams: (returnTo?: InternalHref | null) => build(APP_PATHS.onboardingTeams, [['returnTo', returnTo]]),

  /** 정규 순서: month, panel, date, recordId */
  calendar: (state: { month: YearMonthKey; modal?: CalendarModalState }) => {
    const modal = state.modal ?? { panel: 'none' };
    const params: Array<readonly [string, ParamValue]> = [['month', state.month]];
    if (modal.panel === 'day') {
      params.push(['panel', 'day'], ['date', modal.date]);
    } else if (modal.panel === 'record') {
      params.push(['panel', 'record']);
      if (modal.recordId === RESERVED_NEW_ID && 'date' in modal) params.push(['date', modal.date], ['recordId', RESERVED_NEW_ID]);
      else params.push(['recordId', modal.recordId]);
    }
    return build(APP_PATHS.calendar, params);
  },

  calendarMonth: (month: YearMonthKey) => routeBuilders.calendar({ month }),

  /** 어느 해를 보여줄 달력: 올해는 이번 달, 지난해는 12월, 앞으로의 해는 1월 */
  calendarForYear: (year: number) => {
    const now = currentMonthKey();
    const thisYear = Number(now.slice(0, 4));
    const month = year === thisYear ? now : `${year}-${year < thisYear ? '12' : '01'}`;
    return routeBuilders.calendarMonth(month);
  },

  calendarDay: (month: YearMonthKey, date: LocalDateKey) => routeBuilders.calendar({ month, modal: { panel: 'day', date } }),

  calendarNewRecord: (month: YearMonthKey, date: LocalDateKey) =>
    routeBuilders.calendar({ month, modal: { panel: 'record', recordId: RESERVED_NEW_ID, date } }),

  calendarRecord: (month: YearMonthKey, recordId: string) => routeBuilders.calendar({ month, modal: { panel: 'record', recordId } }),

  settings: (panel?: 'profile' | 'install') => build(APP_PATHS.settings, [['panel', panel]]),

  teams: (teamId?: string) => build(APP_PATHS.teams, teamId ? [['panel', 'team'], ['teamId', teamId]] : []),

  data: () => build(APP_PATHS.data, []),

  importRecords: () => build(APP_PATHS.importRecords, []),

  calendarSync: () => build(APP_PATHS.calendarSync, []),

  /** 기본 달력: 오늘이 속한 월 */
  home: () => routeBuilders.calendarMonth(currentMonthKey()),
};

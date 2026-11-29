import {
  MAX_SUPPORTED_YEAR,
  MIN_SUPPORTED_YEAR,
  isDateKey,
  isMonthKey,
  monthKeyOfDate,
  type LocalDateKey,
  type YearMonthKey,
} from '../utils/localDate';
import { isEntityId, RESERVED_NEW_ID } from '../utils/id';
import type { InternalHref } from './navigationTypes';
import { parseInternalHref, pathnameOf } from './internalHref';
import { APP_PATHS, isOnboardingPath } from './appPaths';

/**
 * URL 상태 타입·파싱·검증을 한곳에서 담당한다.
 * 파싱 결과는 항상 유효한 상태이며, 정리가 필요했던 이유는 issues로 알린다.
 * (페이지는 routeBuilders로 만든 정규 URL과 현재 URL이 다르면 replace한다)
 */

export type RouteIssue =
  | 'invalid-month'
  | 'invalid-date'
  | 'invalid-year'
  | 'invalid-id'
  | 'unknown-panel'
  | 'unsupported-panel'
  | 'invalid-return-to';

export interface RouteParseResult<T> {
  state: T;
  issues: RouteIssue[];
}

function paramsOf(search: string): URLSearchParams {
  return new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
}

/* ---------- 달력 ---------- */

export type CalendarModalState =
  | { panel: 'none' }
  | { panel: 'day'; date: LocalDateKey }
  | { panel: 'record'; recordId: typeof RESERVED_NEW_ID; date: LocalDateKey }
  | { panel: 'record'; recordId: string };

export interface CalendarRouteState {
  month: YearMonthKey;
  modal: CalendarModalState;
}

export function isNewRecordModal(modal: CalendarModalState): modal is { panel: 'record'; recordId: 'new'; date: LocalDateKey } {
  return modal.panel === 'record' && modal.recordId === RESERVED_NEW_ID;
}

export function parseCalendarSearch(search: string, today: LocalDateKey): RouteParseResult<CalendarRouteState> {
  const params = paramsOf(search);
  const issues: RouteIssue[] = [];
  const rawMonth = params.get('month');
  const rawPanel = params.get('panel');
  let modal: CalendarModalState = { panel: 'none' };

  if (rawPanel === 'day') {
    const date = params.get('date');
    if (isDateKey(date)) modal = { panel: 'day', date };
    else issues.push('invalid-date');
  } else if (rawPanel === 'record') {
    const recordId = params.get('recordId');
    if (recordId === RESERVED_NEW_ID) {
      const date = params.get('date');
      if (isDateKey(date)) modal = { panel: 'record', recordId: RESERVED_NEW_ID, date };
      else issues.push('invalid-date');
    } else if (isEntityId(recordId)) {
      modal = { panel: 'record', recordId };
    } else {
      issues.push('invalid-id');
    }
  } else if (rawPanel !== null) {
    issues.push('unknown-panel');
  }

  let month: YearMonthKey;
  const dateBound = modal.panel === 'day' ? modal.date : isNewRecordModal(modal) ? modal.date : null;
  if (rawMonth !== null && isMonthKey(rawMonth)) {
    // 날짜 목록·새 기록은 배경 달력이 그 날짜의 월이어야 한다 (서로 맞지 않으면 정리)
    month = dateBound && monthKeyOfDate(dateBound) !== rawMonth ? monthKeyOfDate(dateBound) : rawMonth;
  } else {
    if (rawMonth !== null) issues.push('invalid-month');
    month = dateBound ? monthKeyOfDate(dateBound) : monthKeyOfDate(today);
  }
  return { state: { month, modal }, issues };
}

/* ---------- 예전 통계 주소 ---------- */

/**
 * 통계는 메인 달력 아래로 합쳤다. 예전 /statistics 주소(북마크·백업 안내 등)는
 * 연도와 열려 있던 기록만 읽어 달력으로 넘긴다.
 */
export interface LegacyStatisticsTarget {
  year: number;
  recordId: string | null;
}

export function parseLegacyStatisticsSearch(search: string, currentYear: number): LegacyStatisticsTarget {
  const params = paramsOf(search);
  const rawYear = params.get('year');
  const parsedYear = rawYear !== null && /^\d{4}$/.test(rawYear) ? Number(rawYear) : Number.NaN;
  const year = Number.isInteger(parsedYear) && parsedYear >= MIN_SUPPORTED_YEAR && parsedYear <= MAX_SUPPORTED_YEAR ? parsedYear : currentYear;
  const recordId = params.get('panel') === 'record' ? params.get('recordId') : null;
  return { year, recordId: isEntityId(recordId) && recordId !== RESERVED_NEW_ID ? recordId : null };
}

/* ---------- 설정 · 팀 관리 · 데이터 ---------- */

export interface SettingsRouteState {
  modal: 'none' | 'profile' | 'install';
}

export function parseSettingsSearch(search: string): RouteParseResult<SettingsRouteState> {
  const panel = paramsOf(search).get('panel');
  if (panel === 'profile') return { state: { modal: 'profile' }, issues: [] };
  if (panel === 'install') return { state: { modal: 'install' }, issues: [] };
  return { state: { modal: 'none' }, issues: panel === null ? [] : ['unknown-panel'] };
}

export type TeamsModalState = { panel: 'none' } | { panel: 'team'; teamId: typeof RESERVED_NEW_ID | string };

export interface TeamsRouteState {
  modal: TeamsModalState;
}

export function parseTeamsSearch(search: string): RouteParseResult<TeamsRouteState> {
  const params = paramsOf(search);
  const panel = params.get('panel');
  if (panel === null) return { state: { modal: { panel: 'none' } }, issues: [] };
  if (panel !== 'team') return { state: { modal: { panel: 'none' } }, issues: ['unknown-panel'] };
  const teamId = params.get('teamId');
  if (teamId === RESERVED_NEW_ID || isEntityId(teamId)) return { state: { modal: { panel: 'team', teamId } }, issues: [] };
  return { state: { modal: { panel: 'none' } }, issues: ['invalid-id'] };
}

/* ---------- 최초 등록 ---------- */

export interface OnboardingRouteState {
  returnTo: InternalHref | null;
}

/**
 * 등록 후 돌아갈 내부 경로. 앱 내부의 허용된 경로만 인정하고,
 * 외부 URL·'//' 주소·시작/등록 화면으로 되돌아가는 값은 거부한다.
 */
export function sanitizeReturnTo(value: unknown): InternalHref | null {
  const href = parseInternalHref(value);
  if (!href) return null;
  const pathname = pathnameOf(href);
  if (pathname === APP_PATHS.splash || isOnboardingPath(pathname)) return null;
  return href;
}

export function parseOnboardingSearch(search: string): RouteParseResult<OnboardingRouteState> {
  const raw = paramsOf(search).get('returnTo');
  if (raw === null) return { state: { returnTo: null }, issues: [] };
  const returnTo = sanitizeReturnTo(raw);
  return { state: { returnTo }, issues: returnTo ? [] : ['invalid-return-to'] };
}

/* ---------- 안내 문구 ---------- */

/** 사용자에게 알릴 필요가 있는 정리 사유만 문장으로 바꾼다. (단순 기본값 보충은 알리지 않음) */
export function describeRouteIssues(issues: readonly RouteIssue[]): string | null {
  if (issues.includes('invalid-month')) return '주소의 월 정보가 올바르지 않아 기본 달력을 보여드려요.';
  if (issues.includes('invalid-date')) return '주소의 날짜가 올바르지 않아 달력을 보여드려요.';
  if (issues.includes('invalid-year')) return '주소의 연도가 올바르지 않아 올해 통계를 보여드려요.';
  if (issues.includes('invalid-id')) return '주소의 기록 정보가 올바르지 않아요.';
  return null;
}

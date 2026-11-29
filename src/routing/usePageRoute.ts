import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { todayDateKey, type YearMonthKey } from '../utils/localDate';
import type { InternalHref } from './navigationTypes';
import { hrefFromLocation } from './internalHref';
import { routeBuilders } from './routeBuilders';
import {
  parseCalendarSearch,
  parseOnboardingSearch,
  parseSettingsSearch,
  parseTeamsSearch,
  type RouteIssue,
} from './routeState';

/**
 * 각 페이지가 자기 query parameter만 해석·변경하도록 돕는 훅.
 * 파싱 → 정규 URL 생성 → 현재 URL과 다르면 replace (기본값 보충·잘못된 값 정리).
 */

type IssueHandler = (issues: RouteIssue[]) => void;

function useCanonicalUrl(canonical: InternalHref, issues: RouteIssue[], onIssue?: IssueHandler) {
  const location = useLocation();
  const navigate = useNavigate();
  const current = hrefFromLocation(location);
  const issueRef = useRef(onIssue);
  issueRef.current = onIssue;
  const reportedKey = useRef<string | null>(null);

  useEffect(() => {
    if (canonical === current) return;
    if (issues.length > 0 && reportedKey.current !== location.key) {
      reportedKey.current = location.key;
      issueRef.current?.(issues);
    }
    navigate(canonical, { replace: true, state: location.state });
  }, [canonical, current, issues, location.key, location.state, navigate]);
}

export function useCalendarRoute(onIssue?: IssueHandler) {
  const location = useLocation();
  const navigate = useNavigate();
  const today = todayDateKey();
  const parsed = useMemo(() => parseCalendarSearch(location.search, today), [location.search, today]);
  const canonical = routeBuilders.calendar(parsed.state);
  useCanonicalUrl(canonical, parsed.issues, onIssue);

  const stateRef = useRef(parsed.state);
  stateRef.current = parsed.state;

  /** 월 이동은 replace (뒤로가기가 월 이동을 하나씩 거슬러 올라가지 않도록) */
  const setMonth = useCallback(
    (month: YearMonthKey) => navigate(routeBuilders.calendar({ month, modal: stateRef.current.modal }), { replace: true }),
    [navigate],
  );

  return { state: parsed.state, setMonth };
}

export function useSettingsRoute() {
  const location = useLocation();
  const parsed = useMemo(() => parseSettingsSearch(location.search), [location.search]);
  useCanonicalUrl(routeBuilders.settings(parsed.state.modal === 'none' ? undefined : parsed.state.modal), parsed.issues);
  return parsed.state;
}

export function useTeamsRoute(onIssue?: IssueHandler) {
  const location = useLocation();
  const parsed = useMemo(() => parseTeamsSearch(location.search), [location.search]);
  const modal = parsed.state.modal;
  useCanonicalUrl(routeBuilders.teams(modal.panel === 'team' ? modal.teamId : undefined), parsed.issues, onIssue);
  return parsed.state;
}

export function useOnboardingRoute(page: 'name' | 'teams') {
  const location = useLocation();
  const parsed = useMemo(() => parseOnboardingSearch(location.search), [location.search]);
  const canonical = page === 'name' ? routeBuilders.onboardingName(parsed.state.returnTo) : routeBuilders.onboardingTeams(parsed.state.returnTo);
  useCanonicalUrl(canonical, parsed.issues);
  return parsed.state;
}

/** 쿼리가 없어야 하는 페이지 (/settings/data) */
export function useParamlessRoute(href: InternalHref) {
  useCanonicalUrl(href, []);
}

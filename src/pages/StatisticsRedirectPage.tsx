import { Navigate, useLocation } from 'react-router';
import { routeBuilders } from '../routing/routeBuilders';
import { parseLegacyStatisticsSearch } from '../routing/routeState';
import { selectRecordById } from '../state/selectors';
import { useHockeyData } from '../state/useHockeyData';
import { currentYear, monthKeyOfDate } from '../utils/localDate';

/**
 * 통계는 메인 달력 아래 한 페이지로 합쳤다. 예전 /statistics 주소로 들어오면
 * 그해를 보여주는 달력으로, 기록이 열려 있던 주소면 그 기록의 달 편집 화면으로 바꿔 보낸다.
 */
export function StatisticsRedirectPage() {
  const location = useLocation();
  const { data, status } = useHockeyData();
  if (status !== 'ready') return null;
  const target = parseLegacyStatisticsSearch(location.search, currentYear());
  const record = target.recordId ? selectRecordById(data, target.recordId) : undefined;
  const href = record ? routeBuilders.calendarRecord(monthKeyOfDate(record.date), record.id) : routeBuilders.calendarForYear(target.year);
  return <Navigate to={href} replace />;
}

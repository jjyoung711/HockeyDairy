import { useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useToast } from '../../../components/ui/Toast';
import { useHockeyData } from '../../../state/useHockeyData';
import {
  selectOpponentNames,
  selectRecordById,
  selectRecordsOnDate,
  selectTeamsById,
  selectTeamsForRecordForm,
} from '../../../state/selectors';
import type { ModalClosePlan } from '../../../routing/navigationTypes';
import { routeBuilders } from '../../../routing/routeBuilders';
import { isNewRecordModal, type CalendarRouteState } from '../../../routing/routeState';
import { useRouteModal } from '../../../routing/useRouteModal';
import { formatDateWithWeekday, monthKeyOfDate, type LocalDateKey } from '../../../utils/localDate';
import { DayRecordsSheet } from '../../records/components/DayRecordsSheet';
import { RecordEditorSheet } from '../../records/components/RecordEditorSheet';
import type { RecordEditorMode } from '../../records/utils/recordDraft';

/**
 * 달력 URL에 맞는 날짜 목록·기록 편집 표시와, 저장·취소·닫기·삭제 후 실제 이동을 담당한다.
 * 화면에는 최상위 모달 하나만 보인다. (기록 편집 중에는 날짜 목록을 함께 그리지 않음)
 */
export function CalendarModalController({ route }: { route: CalendarRouteState }) {
  const { data, status } = useHockeyData();
  const modal = useRouteModal('calendar');
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const exitingRef = useRef(false);
  const pendingPlanRef = useRef<ModalClosePlan | null>(null);
  const { month, modal: panel } = route;

  useEffect(() => {
    exitingRef.current = false;
    pendingPlanRef.current = null;
  }, [location.key]);

  const existingRecordId = panel.panel === 'record' && !isNewRecordModal(panel) ? panel.recordId : null;
  const record = existingRecordId ? selectRecordById(data, existingRecordId) : undefined;
  const missingRecord = status === 'ready' && existingRecordId !== null && !record;

  // 로딩이 끝난 뒤에만 존재 여부를 판단한다. 없으면 짧게 안내하고 소유 페이지로 이동.
  useEffect(() => {
    if (!missingRecord || exitingRef.current) return;
    toast.show('기록을 찾을 수 없어요. 이 기기에 저장된 기록만 열 수 있어요.', { tone: 'error' });
    navigate(routeBuilders.calendarMonth(month), { replace: true });
  }, [missingRecord, month, navigate, toast]);

  const teamsById = useMemo(() => selectTeamsById(data), [data]);
  const opponentNames = useMemo(() => selectOpponentNames(data), [data]);

  if (status !== 'ready' || panel.panel === 'none') return null;

  if (panel.panel === 'day') {
    const date = panel.date;
    return (
      <DayRecordsSheet
        date={date}
        records={selectRecordsOnDate(data, date)}
        teamsById={teamsById}
        onAdd={() => modal.open(routeBuilders.calendarNewRecord(month, date))}
        onSelect={(item) => modal.open(routeBuilders.calendarRecord(month, item.id))}
        onClose={() => modal.close(routeBuilders.calendarMonth(month))}
      />
    );
  }

  // 직접 진입했을 때 닫기 목적지: 해당 날짜(기존 기록은 그 기록의 날짜)의 기록 목록
  const dayListFor = (date: LocalDateKey) => routeBuilders.calendarDay(monthKeyOfDate(date), date);

  let mode: RecordEditorMode;
  let openedDate: LocalDateKey;
  if (isNewRecordModal(panel)) {
    mode = { kind: 'new', date: panel.date };
    openedDate = panel.date;
  } else if (record) {
    mode = { kind: 'edit', record };
    openedDate = record.date;
  } else {
    return null;
  }

  return (
    <RecordEditorSheet
      key={mode.kind === 'new' ? `new:${openedDate}` : `edit:${mode.record.id}`}
      mode={mode}
      teams={selectTeamsForRecordForm(data, record?.teamId)}
      opponentSuggestions={opponentNames}
      onSaved={(saved, info) => {
        toast.show(info.dateChanged ? `${formatDateWithWeekday(saved.date)}에 저장했어요.` : '저장했어요.');
        modal.close(dayListFor(saved.date));
      }}
      onDeleteStart={() => {
        // 삭제 직전에 복귀 목적지를 확보하고, 삭제 직후 '기록 없음' 처리가 끼어들지 않게 한다.
        exitingRef.current = true;
        pendingPlanRef.current = modal.planClose(dayListFor(openedDate));
      }}
      onDeleteCancel={() => {
        exitingRef.current = false;
        pendingPlanRef.current = null;
      }}
      onDeleted={() => {
        toast.show('기록을 삭제했어요.');
        modal.executePlan(pendingPlanRef.current ?? modal.planClose(dayListFor(openedDate)));
      }}
      onClose={() => modal.close(dayListFor(openedDate))}
    />
  );
}

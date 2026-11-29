import { BottomSheet } from '../../../components/ui/BottomSheet';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Icon } from '../../../components/ui/Icon';
import type { HockeyRecord, Team, TeamId } from '../../../domain/types';
import { formatDateWithWeekday, type LocalDateKey } from '../../../utils/localDate';
import { RecordSummaryCard } from './RecordSummaryCard';
import '../records.css';

interface DayRecordsSheetProps {
  date: LocalDateKey;
  records: readonly HockeyRecord[];
  teamsById: ReadonlyMap<TeamId, Team>;
  onAdd: () => void;
  onSelect: (record: HockeyRecord) => void;
  onClose: () => void;
}

/** 선택한 날짜의 기록 목록. 추가·수정 요청은 상위로 전달만 하고 직접 저장·삭제하지 않는다. */
export function DayRecordsSheet({ date, records, teamsById, onAdd, onSelect, onClose }: DayRecordsSheetProps) {
  return (
    <BottomSheet
      open
      title={formatDateWithWeekday(date)}
      onDismiss={onClose}
      testId="day-sheet"
      footer={
        <Button block onClick={onAdd} icon={<Icon name="plus" size={20} />}>
          기록 추가
        </Button>
      }
    >
      {records.length === 0 ? (
        <EmptyState icon="pencil" title="아직 기록이 없어요" />
      ) : (
        <ul className="record-list">
          {records.map((record) => (
            <li key={record.id}>
              <RecordSummaryCard record={record} team={teamsById.get(record.teamId)} onSelect={() => onSelect(record)} />
            </li>
          ))}
        </ul>
      )}
    </BottomSheet>
  );
}

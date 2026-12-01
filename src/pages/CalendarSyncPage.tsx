import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Icon } from '../components/ui/Icon';
import { PageHeader } from '../components/ui/PageHeader';
import { useToast } from '../components/ui/Toast';
import {
  CALENDAR_FEED_ENABLED,
  FEED_CHANGED,
  fetchFeedText,
  feedLines,
  normalizeFeedUrl,
  planFeedSync,
  readFeed,
  staleFeedRecords,
  writeFeed,
  type CalendarFeed,
  type FeedSyncPlan,
} from '../features/import/utils/calendarFeed';
import { writeImportDraft } from '../features/import/utils/importDraft';
import { useCalendarFeedSync } from '../features/import/useCalendarFeedSync';
import '../features/import/calendar-sync.css';
import { routeBuilders } from '../routing/routeBuilders';
import { useNavigateUp } from '../routing/useNavigateUp';
import { useParamlessRoute } from '../routing/usePageRoute';
import { useHockeyData } from '../state/useHockeyData';
import { todayDateKey } from '../utils/localDate';

/** 연결 상태를 이 탭의 다른 화면과 같이 본다 */
function useFeed(): CalendarFeed | null {
  const [feed, setFeed] = useState(readFeed);
  useEffect(() => {
    const update = () => setFeed(readFeed());
    window.addEventListener(FEED_CHANGED, update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener(FEED_CHANGED, update);
      window.removeEventListener('storage', update);
    };
  }, []);
  return feed;
}

function sourceName(url: string): string {
  const host = new URL(url).hostname;
  if (host.endsWith('icloud.com')) return '아이폰 캘린더';
  if (host.startsWith('outlook')) return '아웃룩 캘린더';
  return '구글 캘린더';
}

function whenText(iso: string): string {
  const date = new Date(iso);
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${date.getMonth() + 1}/${date.getDate()} ${hours < 12 ? '오전' : '오후'} ${hours % 12 || 12}:${minutes}`;
}

/**
 * 캘린더 연결: 구글·아이폰 캘린더 주소를 한 번 넣어 두면, 앱을 열 때마다 지난 하키 일정이 저절로 기록된다.
 * 처음 연결할 때만 지난 일정을 미리 보고 넣을지 고른다.
 */
export function CalendarSyncPage() {
  useParamlessRoute(routeBuilders.calendarSync());
  const { data, actions } = useHockeyData();
  const navigate = useNavigate();
  const goUp = useNavigateUp();
  const toast = useToast();
  const feed = useFeed();
  const syncNow = useCalendarFeedSync({ auto: false });

  const [address, setAddress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'connect' | 'sync' | 'past' | null>(null);
  const [found, setFound] = useState<{ url: string; plan: FeedSyncPlan } | null>(null);
  // 예전 규칙으로 들어온 하키 아닌 일정(교회 예배 등)
  const stale = useMemo(() => (feed ? staleFeedRecords(feed, data) : []), [feed, data]);
  const [cleanOpen, setCleanOpen] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const clean = async () => {
    setCleaning(true);
    const result = await actions.deleteRecords(stale.map((record) => record.id));
    setCleaning(false);
    setCleanOpen(false);
    toast.show(result.ok ? `하키가 아닌 기록 ${result.value}개를 지웠어요` : result.error, result.ok ? undefined : { tone: 'error' });
  };

  const connect = async () => {
    const checked = normalizeFeedUrl(address);
    if (!checked.ok) {
      setError(checked.error);
      return;
    }
    setError(null);
    setBusy('connect');
    try {
      const text = await fetchFeedText(checked.url);
      const plan = planFeedSync(text, data, { seen: [], events: {} }, todayDateKey());
      if (plan.freshLines.length === 0) {
        finish(checked.url, plan, false);
        return;
      }
      setFound({ url: checked.url, plan });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '캘린더를 받아 오지 못했어요.');
    } finally {
      setBusy(null);
    }
  };

  /** 연결을 저장한다. 지금 본 지난 일정은 '본 것'으로 남겨, 앞으로는 새 일정만 저절로 들어온다. */
  const finish = (url: string, plan: FeedSyncPlan, reviewPast: boolean) => {
    const now = new Date().toISOString();
    writeFeed({ url, seen: [], events: plan.events, lastSync: now, lastAttempt: now, lastError: null });
    setFound(null);
    setAddress('');
    if (reviewPast) {
      writeImportDraft(plan.freshLines.join('\n'));
      toast.show('연결했어요. 지난 일정을 확인하고 넣어 주세요.');
      navigate(routeBuilders.importRecords());
      return;
    }
    toast.show('연결했어요. 이제 하키 일정이 저절로 기록돼요.');
  };

  const checkNow = async () => {
    setBusy('sync');
    const outcome = await syncNow(true);
    setBusy(null);
    if (!outcome.ok) toast.show(outcome.error, { tone: 'error' });
    else if ('added' in outcome && outcome.added === 0 && outcome.fixed === 0) toast.show('새 하키 일정이 없어요.');
  };

  /** 연결된 캘린더의 지난 하키 일정을 모두 복원 칸으로 (이미 있는 기록은 미리보기에서 건너뛴다) */
  const reviewPast = async () => {
    if (!feed) return;
    setBusy('past');
    try {
      const lines = feedLines(await fetchFeedText(feed.url), data.teams, todayDateKey());
      if (lines.length === 0) {
        toast.show('지난 하키 일정이 없어요.');
        return;
      }
      writeImportDraft(lines.join('\n'));
      navigate(routeBuilders.importRecords());
    } catch (failure) {
      toast.show(failure instanceof Error ? failure.message : '캘린더를 받아 오지 못했어요.', { tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const disconnect = () => {
    writeFeed(null);
    toast.show('캘린더 연결을 끊었어요. 넣은 기록은 그대로 있어요.');
  };

  return (
    <div className="page sync-page" data-testid="calendar-sync-page">
      <PageHeader title="캘린더 연결" backLabel="설정" onBack={() => goUp(routeBuilders.settings())} />
      <p className="sync-lead">캘린더 주소를 한 번 넣어 두면, 앱을 열 때마다 지난 하키 일정이 저절로 기록돼요. 이제 캘린더만 적으면 돼요.</p>

      {!CALENDAR_FEED_ENABLED ? (
        <p className="notice notice--warning section" data-testid="sync-unavailable">
          <Icon name="alert" size={20} />
          <span>홈 화면에 추가한 웹앱에서만 돼요.</span>
        </p>
      ) : null}

      {feed ? (
        <section className="sync-card section" data-testid="sync-connected">
          <div className="sync-status">
            <span className="sync-status-icon" aria-hidden="true">
              <Icon name="calendar" size={22} />
            </span>
            <div>
              <p className="sync-status-name">{sourceName(feed.url)} 연결됨</p>
              <p className={feed.lastError ? 'field-error' : 'sync-status-time'} data-testid="sync-status">
                {feed.lastError ?? (feed.lastSync ? `마지막 확인 ${whenText(feed.lastSync)}` : '아직 확인 전')}
              </p>
            </div>
          </div>
          {stale.length > 0 ? (
            <div className="sync-stale" data-testid="sync-stale">
              <p className="sync-stale-title">
                하키가 아닌 일정에서 들어온 기록 <b>{stale.length}</b>개
              </p>
              <ul className="sync-stale-list">
                {stale.slice(0, 5).map((record) => (
                  <li key={record.id}>
                    {record.date.replace(/-/g, '.')} {record.memo || (record.kind === 'match' ? '경기' : '훈련')}
                  </li>
                ))}
                {stale.length > 5 ? <li>외 {stale.length - 5}개</li> : null}
              </ul>
              <Button block variant="danger" onClick={() => setCleanOpen(true)}>
                {stale.length}개 지우기
              </Button>
            </div>
          ) : null}
          <div className="sync-actions">
            <Button block icon={<Icon name="refresh" size={20} />} busy={busy === 'sync'} disabled={busy !== null} onClick={() => void checkNow()}>
              지금 확인
            </Button>
            <Button block variant="secondary" busy={busy === 'past'} disabled={busy !== null} onClick={() => void reviewPast()}>
              지난 일정 다시 보기
            </Button>
            <Button block variant="danger-ghost" disabled={busy !== null} onClick={disconnect}>
              연결 끊기
            </Button>
          </div>
          <ConfirmDialog
            open={cleanOpen}
            title={`기록 ${stale.length}개를 지울까요?`}
            message="하키가 아닌 일정(교회 예배 등)에서 잘못 들어온 기록이에요. 지우면 되돌릴 수 없어요."
            confirmLabel="지우기"
            tone="danger"
            busy={cleaning}
            onCancel={() => setCleanOpen(false)}
            onConfirm={clean}
          />
        </section>
      ) : found ? (
        <section className="sync-card section" data-testid="sync-found">
          <p className="sync-found-title">
            지난 하키 일정 <b>{found.plan.freshLines.length}</b>개를 찾았어요
          </p>
          {found.plan.parsed.skippedCount > 0 ? <p className="sync-status-time">이미 앱에 있는 {found.plan.parsed.skippedCount}개는 빼요</p> : null}
          <div className="sync-actions">
            {found.plan.parsed.readyCount > 0 ? (
              <Button block onClick={() => finish(found.url, found.plan, true)}>
                {found.plan.parsed.readyCount}개 미리 보고 넣기
              </Button>
            ) : null}
            <Button block variant="secondary" onClick={() => finish(found.url, found.plan, false)}>
              지난 일정은 빼고 앞으로만
            </Button>
          </div>
        </section>
      ) : (
        <section className="section">
          <div className="field">
            <label className="field-label" id="sync-url-label" htmlFor="sync-url">
              캘린더 주소
            </label>
            <input
              id="sync-url"
              className="input"
              type="url"
              inputMode="url"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder="webcal://… 또는 https://…/basic.ics"
              value={address}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'sync-url-error' : undefined}
              onChange={(event) => setAddress(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  void connect();
                }
              }}
            />
            {error ? (
              <p className="field-error" id="sync-url-error" role="alert">
                {error}
              </p>
            ) : null}
          </div>
          <Button block busy={busy === 'connect'} disabled={!address.trim() || busy !== null || !CALENDAR_FEED_ENABLED} onClick={() => void connect()}>
            연결
          </Button>

          <details className="import-guide sync-guide" open>
            <summary>주소 찾는 법</summary>
            <p className="import-guide-title">구글 캘린더 (아이폰에서 구글 계정 캘린더를 써도 이쪽)</p>
            <ol>
              <li>컴퓨터 또는 사파리에서 calendar.google.com (휴대폰은 주소창 aA → 데스크톱 웹사이트 요청)</li>
              <li>왼쪽 하키 캘린더 옆 ⋮ → 설정 및 공유</li>
              <li>아래쪽 캘린더 통합 → iCal 형식의 비공개 주소 (눈 모양을 눌러 보이게) 복사</li>
            </ol>
            <p className="import-guide-title">아이폰 캘린더 (iCloud 캘린더만)</p>
            <ol>
              <li>캘린더 앱 → 아래쪽 캘린더 → 하키 캘린더 옆 ⓘ</li>
              <li>공개 캘린더 켜기 → 링크 공유 → 복사</li>
              <li>공개 캘린더가 안 보이면 구글 캘린더예요 → 위 구글 방법으로</li>
            </ol>
            <p className="import-guide-title">가져오는 일정</p>
            <ol>
              <li>하키·아이스하키·한돈배가 있거나, 내 팀 이름과 훈련·경기·점수·링크 이름만 적힌 일정</li>
              <li>다른 하키팀 이름(트리걸스 등)이 있으면 그 팀과의 경기로</li>
              <li>훈련·경기는 그 말만 있을 때만 (노래 경기는 빼요). 대회는 하키 말이 아니라 대회가 들어간 일정은 빼요</li>
              <li>교회·택배·회식·직관·장비 사기·가족 하키·다른 운동 일정은 빼요</li>
            </ol>
            <p className="import-guide-title">일정 제목 적는 법</p>
            <ol>
              <li>훈련: 블랙핑크 훈련 → 1시간 30분</li>
              <li>경기: 블랙핑크 경기 트리걸스 3:0 또는 블랙핑크 트리걸스 3:0 → 1시간, 상대·점수까지</li>
              <li>경기·게임이라는 말이나 상대 팀 이름이 없으면 훈련 (10:15 같은 숫자는 메모로)</li>
              <li>점수는 한 팀 0~15점. 경기 끝나고 제목에 붙여도 고쳐져요</li>
            </ol>
            <p className="import-guide-end">하키 일정만 모아 둔 캘린더를 쓰면 가장 깔끔해요. 다른 캘린더라도 팀 이름이나 '하키'·'경기'가 들어간 일정만 가져와요. 주소는 이 휴대폰에만 저장돼요.</p>
          </details>
        </section>
      )}
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Icon } from '../components/ui/Icon';
import { PageHeader } from '../components/ui/PageHeader';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { useToast } from '../components/ui/Toast';
import {
  CALENDAR_FEED_ENABLED,
  FEED_CHANGED,
  fetchFeedText,
  feedLines,
  isNaverFeed,
  missedRecordInput,
  normalizeFeedUrl,
  normalizeNaverId,
  planFeedSync,
  readFeed,
  staleFeedRecords,
  writeFeed,
  type CalendarFeed,
  type FeedSyncPlan,
  type MissedEvent,
  type UNDECIDED_CHOICE,
} from '../features/import/utils/calendarFeed';
import { MissedEventList } from '../features/import/components/MissedEventList';
import { UndecidedTeamMove } from '../features/import/components/UndecidedTeamMove';
import type { TeamId } from '../domain/types';
import { addScheduleLines, writeImportDraft } from '../features/import/utils/importDraft';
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
  if (isNaverFeed(url)) return '네이버 캘린더';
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

  const [source, setSource] = useState<'url' | 'naver'>('url');
  const [address, setAddress] = useState('');
  const [naverId, setNaverId] = useState('');
  const [naverPassword, setNaverPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'connect' | 'sync' | 'past' | null>(null);
  const [found, setFound] = useState<{ url: string; password?: string; plan: FeedSyncPlan } | null>(null);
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

  // 빠진 일정: 팀을 골라 훈련·경기로 넣거나, 목록에서 뺀다
  const [missedBusy, setMissedBusy] = useState<string | null>(null);
  const addMissed = async (item: MissedEvent, kind: 'training' | 'match', team: TeamId | typeof UNDECIDED_CHOICE) => {
    setMissedBusy(item.key);
    try {
      const { input, newTeam } = missedRecordInput(item, kind, team, data);
      const saved = await actions.importRecords([input], newTeam ? [{ id: newTeam.id, name: newTeam.name, color: newTeam.color, icon: newTeam.icon, defaultMinutes: newTeam.defaultMinutes }] : []);
      if (!saved.ok) {
        toast.show(saved.error, { tone: 'error' });
        return;
      }
      const record = saved.value.records[0];
      const latest = readFeed();
      if (latest && record) {
        const previous = latest.events[item.key];
        writeFeed({
          ...latest,
          events: { ...latest.events, [item.key]: { line: previous?.line ?? item.title, recordId: record.id, stamp: record.updatedAt, manual: true } },
          missed: (latest.missed ?? []).filter((other) => other.key !== item.key),
        });
      }
      toast.show(`${item.title} · ${kind === 'match' ? '경기로' : '훈련으로'} 넣었어요`);
    } finally {
      setMissedBusy(null);
    }
  };
  const dismissMissed = (item: MissedEvent) => {
    const latest = readFeed();
    if (!latest) return;
    const previous = latest.events[item.key];
    writeFeed({
      ...latest,
      events: { ...latest.events, [item.key]: { ...(previous ?? { line: item.title }), dismissed: true } },
      missed: (latest.missed ?? []).filter((other) => other.key !== item.key),
    });
  };

  const connect = async () => {
    const naver = source === 'naver';
    const checked = naver ? normalizeNaverId(naverId) : normalizeFeedUrl(address);
    const password = naver ? naverPassword.replace(/\s+/g, '') : undefined;
    if (!checked.ok || (naver && !password)) {
      setError(checked.ok ? '애플리케이션 비밀번호를 넣어 주세요.' : checked.error);
      return;
    }
    setError(null);
    setBusy('connect');
    try {
      const text = await fetchFeedText(checked.url, password);
      const plan = planFeedSync(text, data, { seen: [], events: {} }, todayDateKey());
      if (plan.freshLines.length === 0) {
        finish(checked.url, plan, false, password);
        return;
      }
      setFound({ url: checked.url, password, plan });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '캘린더를 받아 오지 못했어요.');
    } finally {
      setBusy(null);
    }
  };

  /** 연결을 저장한다. 지금 본 지난 일정은 '본 것'으로 남겨, 앞으로는 새 일정만 저절로 들어온다. */
  const finish = (url: string, plan: FeedSyncPlan, reviewPast: boolean, password?: string) => {
    const now = new Date().toISOString();
    // '지난 일정은 빼고 앞으로만'이면 오늘부터의 일정만 저절로 넣고, 빠진 일정 목록에도 지난 일정은 올리지 않는다
    // 미리 보고 넣으면 넣은 뒤 다음 확인 때 빠진 일정을 다시 센다
    writeFeed({ url, ...(password ? { password } : {}), seen: [], events: plan.events, from: reviewPast ? null : todayDateKey(), missed: [], lastSync: now, lastAttempt: now, lastError: null });
    setFound(null);
    setAddress('');
    setNaverId('');
    setNaverPassword('');
    if (reviewPast) {
      writeImportDraft(plan.freshLines.join('\n'));
      addScheduleLines(plan.freshLines);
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
      const lines = feedLines(await fetchFeedText(feed.url, feed.password), data.teams, todayDateKey());
      if (lines.length === 0) {
        toast.show('지난 하키 일정이 없어요.');
        return;
      }
      writeImportDraft(lines.join('\n'));
      addScheduleLines(lines);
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
          <MissedEventList items={feed.missed ?? []} teams={data.teams} busyKey={missedBusy} onAdd={(item, kind, team) => void addMissed(item, kind, team)} onDismiss={dismissMissed} />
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
            {found.plan.parsed.inputs.length > 0 ? (
              <Button block onClick={() => finish(found.url, found.plan, true, found.password)}>
                {found.plan.parsed.inputs.length}개 미리 보고 넣기
              </Button>
            ) : null}
            <Button block variant="secondary" onClick={() => finish(found.url, found.plan, false, found.password)}>
              지난 일정은 빼고 앞으로만
            </Button>
          </div>
        </section>
      ) : (
        <section className="section">
          <SegmentedControl
            ariaLabel="캘린더 종류"
            value={source}
            onChange={(value) => {
              setSource(value);
              setError(null);
            }}
            options={[
              { value: 'url', label: '구글·아이폰' },
              { value: 'naver', label: '네이버' },
            ]}
          />
          {source === 'url' ? (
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
          ) : (
            <>
              <div className="field">
                <label className="field-label" htmlFor="sync-naver-id">
                  네이버 아이디
                </label>
                <input
                  id="sync-naver-id"
                  className="input"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="off"
                  spellCheck={false}
                  value={naverId}
                  onChange={(event) => setNaverId(event.target.value)}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="sync-naver-password">
                  애플리케이션 비밀번호
                </label>
                <input
                  id="sync-naver-password"
                  className="input"
                  type="password"
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  value={naverPassword}
                  aria-invalid={error ? true : undefined}
                  aria-describedby="sync-naver-hint"
                  onChange={(event) => setNaverPassword(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      void connect();
                    }
                  }}
                />
                <p className="field-hint" id="sync-naver-hint">
                  네이버 내정보 › 보안설정 › 2단계 인증 › 애플리케이션 비밀번호
                </p>
                {error ? (
                  <p className="field-error" role="alert">
                    {error}
                  </p>
                ) : null}
              </div>
            </>
          )}
          <Button block busy={busy === 'connect'} disabled={(source === 'url' ? !address.trim() : !naverId.trim() || !naverPassword.trim()) || busy !== null || !CALENDAR_FEED_ENABLED} onClick={() => void connect()}>
            연결
          </Button>

        </section>
      )}

      <UndecidedTeamMove />
    </div>
  );
}

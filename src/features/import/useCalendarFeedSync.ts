import { useCallback, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { useToast } from '../../components/ui/Toast';
import { useHockeyData } from '../../state/useHockeyData';
import { todayDateKey } from '../../utils/localDate';
import { routeBuilders } from '../../routing/routeBuilders';
import { CALENDAR_FEED_ENABLED, FEED_POLL_MS, feedDue, fetchFeedText, planFeedSync, readFeed, staleFeedRecords, writeFeed } from './utils/calendarFeed';

export type FeedSyncOutcome = { ok: true; added: number; fixed: number; teams: number } | { ok: false; error: string } | { ok: true; skipped: true };

/** 여러 화면에서 불러도 한 번에 하나만 받아 온다 */
let running = false;
/** 앱을 연 뒤 처음 한 번은 간격과 상관없이 바로 받아 온다 */
let openedSync = false;
/** 하키 아닌 기록 정리·빠진 일정 알림은 앱을 열 때 한 번만 */
let staleNoticeShown = false;
let missedNoticeShown = false;

/**
 * 연결된 캘린더에서 새 하키 일정을 가져와 기록으로 넣는다.
 * auto면 앱을 열 때와 다시 볼 때(10분 간격) 저절로 한다.
 */
export function useCalendarFeedSync(options: { auto: boolean }) {
  const { data, actions } = useHockeyData();
  const toast = useToast();
  const navigate = useNavigate();
  const autoRef = useRef(options.auto);
  autoRef.current = options.auto;
  const dataRef = useRef(data);
  dataRef.current = data;

  const syncNow = useCallback(
    async (force: boolean): Promise<FeedSyncOutcome> => {
      const feed = readFeed();
      if (!CALENDAR_FEED_ENABLED || !feed || running || !dataRef.current.onboarded) return { ok: true, skipped: true };
      if (!force && !feedDue(feed)) return { ok: true, skipped: true };
      running = true;
      const attempt = new Date().toISOString();
      try {
        let text: string;
        try {
          text = await fetchFeedText(feed.url, feed.password);
        } catch (error) {
          const message = error instanceof Error ? error.message : '캘린더를 받아 오지 못했어요.';
          const latest = readFeed();
          if (latest && latest.url === feed.url) writeFeed({ ...latest, lastAttempt: attempt, lastError: message });
          return { ok: false, error: message };
        }
        const latest = readFeed();
        // 받는 사이에 연결을 끊었거나 바꿨으면 넣지 않는다
        if (!latest || latest.url !== feed.url) return { ok: true, skipped: true };
        const plan = planFeedSync(text, dataRef.current, latest, todayDateKey());
        const events = { ...plan.events };
        let added = 0;
        let teams = 0;
        let fixed = 0;
        const recordIds: string[] = [];
        const teamIds: string[] = [];
        if (plan.parsed.inputs.length > 0) {
          const saved = await actions.importRecords(
            plan.parsed.inputs,
            plan.parsed.newTeams.map((team) => ({ id: team.id, name: team.name, color: team.color, icon: team.icon, defaultMinutes: team.defaultMinutes })),
          );
          if (!saved.ok) {
            writeFeed({ ...latest, lastAttempt: attempt, lastError: saved.error });
            return { ok: false, error: saved.error };
          }
          // 넣은 기록을 일정에 이어 둔다: 나중에 제목(점수)을 고치면 기록도 고친다
          saved.value.records.forEach((record, index) => {
            const key = plan.addKeys[index];
            const event = key ? events[key] : undefined;
            if (key && event) events[key] = { ...event, recordId: record.id, stamp: record.updatedAt };
            recordIds.push(record.id);
          });
          teamIds.push(...saved.value.teams.map((team) => team.id));
          added = recordIds.length;
          teams = teamIds.length;
        }
        // 제목이 바뀐 일정, 나중에 적은 점수
        for (const update of plan.updates) {
          const saved = await actions.saveRecord(update.recordId, update.input);
          if (!saved.ok) continue;
          fixed += 1;
          const event = events[update.key];
          if (event && update.linked) events[update.key] = { ...event, recordId: saved.value.record.id, stamp: saved.value.record.updatedAt };
        }
        if (added > 0 || fixed > 0) {
          const parts = [added > 0 ? `기록 ${added}개를 가져왔어요` : null, fixed > 0 ? `${fixed}개를 고쳤어요` : null, teams > 0 ? `새 팀 ${teams}개` : null].filter(Boolean);
          toast.show(
            `캘린더에서 ${parts.join(' · ')}`,
            added > 0
              ? {
                  action: {
                    label: '되돌리기',
                    onPress: () => {
                      // 본 일정으로 남겨 두므로 다음에 다시 들어오지 않는다
                      void actions.deleteRecords(recordIds, teamIds).then((undone) => toast.show(undone.ok ? '가져온 기록을 뺐어요' : undone.error, undone.ok ? undefined : { tone: 'error' }));
                    },
                  },
                }
              : undefined,
          );
        }
        // 빠진 일정 목록: 이번에 넣은 일정은 빼고
        const missed = plan.missed.filter((item) => !events[item.key]?.recordId);
        const newlyMissed = missed.filter((item) => !(latest.missed ?? []).some((old) => old.key === item.key)).length;
        writeFeed({ ...latest, events, missed, lastSync: attempt, lastAttempt: attempt, lastError: null });
        // 예전 규칙으로 들어온 하키 아닌 기록(교회 예배 등)이 있으면 정리하러 가자고 한 번 알린다
        let noticed = false;
        if (autoRef.current && added === 0 && fixed === 0 && !staleNoticeShown) {
          const stale = staleFeedRecords({ events }, dataRef.current);
          if (stale.length > 0) {
            staleNoticeShown = true;
            noticed = true;
            toast.show(`하키가 아닌 일정에서 들어온 기록 ${stale.length}개가 있어요`, {
              action: { label: '정리하기', onPress: () => navigate(routeBuilders.calendarSync()) },
            });
          }
        }
        // 새로 빠진 하키 의심 일정이 있으면 한 번 알린다
        if (autoRef.current && added === 0 && fixed === 0 && !noticed && !missedNoticeShown && newlyMissed > 0) {
          missedNoticeShown = true;
          toast.show(`빠진 하키 일정 ${missed.length}개`, { action: { label: '보기', onPress: () => navigate(routeBuilders.calendarSync()) } });
        }
        return { ok: true, added, fixed, teams };
      } finally {
        running = false;
      }
    },
    [actions, toast, navigate],
  );

  // 앱을 열면 바로, 앱으로 돌아오면(1분 넘게 지났으면) 다시, 켜 둔 동안은 5분마다 캘린더를 본다.
  // (캘린더에 적은 지난·오늘 하키 일정이 따로 누르지 않아도 들어온다)
  useEffect(() => {
    if (!options.auto || !CALENDAR_FEED_ENABLED) return;
    const first = !openedSync;
    openedSync = true;
    void syncNow(first);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void syncNow(false);
    };
    const onShow = (event: PageTransitionEvent) => {
      // 뒤로 가기 저장본에서 되살아난 경우(아이폰 홈 화면 앱)
      if (event.persisted) void syncNow(false);
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void syncNow(false);
    }, FEED_POLL_MS);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    window.addEventListener('pageshow', onShow);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      window.removeEventListener('pageshow', onShow);
    };
  }, [options.auto, syncNow]);

  return syncNow;
}

import { useCallback, useEffect, useRef } from 'react';
import { useToast } from '../../components/ui/Toast';
import { useHockeyData } from '../../state/useHockeyData';
import { todayDateKey } from '../../utils/localDate';
import { CALENDAR_FEED_ENABLED, feedDue, fetchFeedText, planFeedSync, readFeed, writeFeed } from './utils/calendarFeed';

export type FeedSyncOutcome = { ok: true; added: number; teams: number } | { ok: false; error: string } | { ok: true; skipped: true };

/** 여러 화면에서 불러도 한 번에 하나만 받아 온다 */
let running = false;

/**
 * 연결된 캘린더에서 새 하키 일정을 가져와 기록으로 넣는다.
 * auto면 앱을 열 때와 다시 볼 때(10분 간격) 저절로 한다.
 */
export function useCalendarFeedSync(options: { auto: boolean }) {
  const { data, actions } = useHockeyData();
  const toast = useToast();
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
          text = await fetchFeedText(feed.url);
        } catch (error) {
          const message = error instanceof Error ? error.message : '캘린더를 받아 오지 못했어요.';
          const latest = readFeed();
          if (latest && latest.url === feed.url) writeFeed({ ...latest, lastAttempt: attempt, lastError: message });
          return { ok: false, error: message };
        }
        const latest = readFeed();
        // 받는 사이에 연결을 끊었거나 바꿨으면 넣지 않는다
        if (!latest || latest.url !== feed.url) return { ok: true, skipped: true };
        const plan = planFeedSync(text, dataRef.current, latest.seen, todayDateKey());
        let added = 0;
        let teams = 0;
        if (plan.parsed.readyCount > 0) {
          const saved = await actions.importRecords(
            plan.parsed.inputs,
            plan.parsed.newTeams.map((team) => ({ id: team.id, name: team.name, color: team.color, icon: team.icon, defaultMinutes: team.defaultMinutes })),
          );
          if (!saved.ok) {
            writeFeed({ ...latest, lastAttempt: attempt, lastError: saved.error });
            return { ok: false, error: saved.error };
          }
          const recordIds = saved.value.records.map((record) => record.id);
          const teamIds = saved.value.teams.map((team) => team.id);
          added = recordIds.length;
          teams = teamIds.length;
          toast.show(`캘린더에서 기록 ${added}개를 가져왔어요${teams > 0 ? ` · 새 팀 ${teams}개` : ''}`, {
            action: {
              label: '되돌리기',
              onPress: () => {
                // 본 일정으로 남겨 두므로 다음에 다시 들어오지 않는다
                void actions.deleteRecords(recordIds, teamIds).then((undone) => toast.show(undone.ok ? '가져온 기록을 뺐어요' : undone.error, undone.ok ? undefined : { tone: 'error' }));
              },
            },
          });
        }
        writeFeed({ ...latest, seen: plan.seen, lastSync: attempt, lastAttempt: attempt, lastError: null });
        return { ok: true, added, teams };
      } finally {
        running = false;
      }
    },
    [actions, toast],
  );

  useEffect(() => {
    if (!options.auto || !CALENDAR_FEED_ENABLED) return;
    void syncNow(false);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void syncNow(false);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [options.auto, syncNow]);

  return syncNow;
}

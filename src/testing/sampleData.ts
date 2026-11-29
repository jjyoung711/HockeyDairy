import { APP_SCHEMA_VERSION, type AppData, type HockeyRecord, type SkillId, type SkillMinutes, type Team } from '../domain/types';
import { daysInMonth, pad2, toDateKey, weekdayOf } from '../utils/localDate';

/**
 * 테스트·화면 확인용 예시 데이터 (앱 화면에서는 쓰지 않는다).
 * 매번 같은 결과가 나오도록 고정 시드를 쓴다.
 */

function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TEAM_A = 'sample-team-blackpink';
const TEAM_B = 'sample-team-whitebears';
const TEAM_C = 'sample-team-dawn';

const SKILL_POOL: SkillId[] = ['insideEdge', 'outsideEdge', 'turn', 'stop', 'skating', 'backSkating', 'puckHandling', 'positioning', 'shooting', 'goalie'];

export function createSampleData(): AppData {
  const created = '2025-10-01T00:00:00.000Z';
  const teams: Team[] = [
    { id: TEAM_A, name: '블랙핑크', color: '#ee7fac', icon: 'heart', defaultMinutes: 90, active: true, createdAt: created },
    { id: TEAM_B, name: '화이트베어스', color: '#257de0', icon: 'bear', defaultMinutes: 60, active: true, createdAt: created },
    { id: TEAM_C, name: '새벽반', color: '#008a17', icon: 'diamond', defaultMinutes: 120, active: false, createdAt: created },
  ];

  const random = seededRandom(20261127);
  const records: HockeyRecord[] = [];
  const usedSlots = new Map<string, number>();
  let counter = 0;

  const meta = (date: string) => {
    const slot = usedSlots.get(date) ?? 0;
    usedSlots.set(date, slot + 1);
    counter += 1;
    const stamp = `${date}T${pad2(1 + slot)}:00:00.000Z`;
    return { id: `sample-record-${String(counter).padStart(3, '0')}`, createdAt: stamp, updatedAt: stamp };
  };

  const randomSkills = (total: number): SkillMinutes => {
    const result: SkillMinutes = {};
    let remaining = total;
    // 웜업으로 시작하고, 긴 훈련은 미니게임·스트레칭으로 마무리하는 흐름
    result.warmup = total >= 60 ? 10 : 5;
    remaining -= result.warmup;
    if (total >= 90 && random() < 0.6) {
      result.miniGame = 25;
      remaining -= 25;
    }
    if (total >= 90) {
      result.stretching = 5;
      remaining -= 5;
    }
    const unclassified = [0, 0, 0, 10, 15][Math.floor(random() * 5)] ?? 0;
    remaining -= unclassified;
    const pool = [...SKILL_POOL].sort(() => random() - 0.5).slice(0, 2 + Math.floor(random() * 3));
    pool.forEach((skill, index) => {
      if (remaining <= 0) return;
      const last = index === pool.length - 1;
      const chunk = last ? remaining : Math.min(remaining, 5 * (2 + Math.floor(random() * 3)));
      result[skill] = chunk;
      remaining -= chunk;
    });
    return result;
  };

  const training = (date: string, teamId: string, total: number, memo = '') => {
    records.push({ ...meta(date), kind: 'training', date, teamId, totalMinutes: total, skillMinutes: randomSkills(total), memo });
  };
  const match = (date: string, teamId: string, opponentName: string, myScore: number, opponentScore: number, total: number, memo = '') => {
    records.push({ ...meta(date), kind: 'match', date, teamId, totalMinutes: total, opponentName, myScore, opponentScore, memo });
  };

  // 2025년 기록 (연도 필터 확인용)
  training('2025-11-04', TEAM_A, 90);
  training('2025-11-18', TEAM_A, 90, '첫 정기 훈련');
  training('2025-12-02', TEAM_A, 90);
  match('2025-12-13', TEAM_A, '레드윙즈', 2, 3, 60);
  match('2025-12-20', TEAM_A, '블루샤크', 3, 1, 50, '연말 친선전');

  // 숨긴 팀의 과거 기록 (숨겨도 통계에 남는지 확인용)
  training('2026-09-05', TEAM_C, 120);
  training('2026-09-12', TEAM_C, 120);

  const gameDays = new Set(['2026-09-19', '2026-10-10', '2026-10-17', '2026-10-24', '2026-11-07', '2026-11-08', '2026-11-14', '2026-11-21', '2026-11-22']);
  const memos = ['아웃사이드 턴 엣지 감각이 좋아짐', '슈팅 정확도 더 연습하기', '', '', '', '스틱 핸들링 콘 드릴'];

  for (const month of [9, 10, 11]) {
    const last = month === 11 ? 26 : daysInMonth(2026, month);
    for (let day = 1; day <= last; day += 1) {
      const date = toDateKey({ year: 2026, month, day });
      const weekday = weekdayOf({ year: 2026, month, day });
      if ((weekday === 2 || weekday === 4) && random() > 0.15) {
        training(date, TEAM_A, 90, memos[Math.floor(random() * memos.length)] ?? '');
      }
      if (weekday === 6 && month >= 10 && !gameDays.has(date) && random() > 0.25) {
        training(date, TEAM_B, 60);
      }
    }
  }

  match('2026-09-19', TEAM_A, '레드윙즈', 3, 2, 60, '역전승');
  match('2026-10-10', TEAM_A, '블루샤크', 1, 4, 60);
  match('2026-10-17', TEAM_B, '블루샤크', 2, 1, 50);
  match('2026-10-24', TEAM_A, '아이언맨스', 2, 2, 60);
  match('2026-11-07', TEAM_A, '레드윙즈', 4, 1, 60);
  match('2026-11-08', TEAM_B, '레드윙즈', 3, 3, 50);
  match('2026-11-14', TEAM_A, '썬더볼트', 0, 3, 60);
  training('2026-11-21', TEAM_A, 40, '경기 전 몸풀기');
  match('2026-11-21', TEAM_A, '썬더볼트', 2, 1, 45, '서울시장배 1경기');
  match('2026-11-21', TEAM_A, '아이언맨스', 1, 2, 45, '서울시장배 2경기');
  match('2026-11-22', TEAM_A, '레드윙즈', 5, 2, 45, '서울시장배 결승');

  records.sort((a, b) => (a.date === b.date ? a.createdAt.localeCompare(b.createdAt) : a.date.localeCompare(b.date)));

  return {
    schemaVersion: APP_SCHEMA_VERSION,
    onboarded: true,
    user: { name: '정지영' },
    teams,
    records,
  };
}

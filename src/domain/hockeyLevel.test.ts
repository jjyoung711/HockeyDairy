import { describe, expect, it } from 'vitest';
import type { HockeyRecord } from './types';
import { hockeyLevel, levelFromXp } from './hockeyLevel';

const stamp = '2026-01-01T00:00:00.000Z';
const rec = (date: string, minutes: number, teamId = 'a'): HockeyRecord => ({ id: `${date}-${minutes}-${teamId}`, kind: 'training', date, teamId, totalMinutes: minutes, memo: '', skillMinutes: {}, createdAt: stamp, updatedAt: stamp });

describe('하키 성장', () => {
  it('분을 모든 날짜·팀에 걸쳐 먼저 더하고 60분마다 1 XP (남은 분은 이월)', () => {
    expect(hockeyLevel([rec('2026-11-02', 30), rec('2026-11-06', 30, 'b')]).xp).toBe(1);
    expect(hockeyLevel([rec('2026-11-02', 120)]).xp).toBe(2);
    expect(hockeyLevel([rec('2026-11-02', 59)]).xp).toBe(0);
    expect(hockeyLevel([rec('2026-11-02', 89), rec('2026-11-03', 31)]).xp).toBe(2);
  });

  it('레벨: 0 · 100 · 500 · 1000 · 1500 · 2000 · 2500 · 3000 XP, 진행률은 단계 안에서', () => {
    expect(levelFromXp(0)).toMatchObject({ level: 1, name: '하키 아기', percent: 0, inLevel: 0, levelSize: 100, toNext: 100, nextName: '하키 어린이' });
    expect(levelFromXp(99)).toMatchObject({ level: 1, percent: 99, toNext: 1 });
    expect(levelFromXp(100)).toMatchObject({ level: 2, name: '하키 어린이', percent: 0, inLevel: 0, levelSize: 400 });
    expect(levelFromXp(236)).toMatchObject({ level: 2, inLevel: 136, levelSize: 400, percent: 34, toNext: 264, nextName: '하키 청소년' });
    expect(levelFromXp(500)).toMatchObject({ level: 3, name: '하키 청소년', levelSize: 500 });
    expect(levelFromXp(1250)).toMatchObject({ level: 4, name: '하키 어른', inLevel: 250, percent: 50 });
    expect(levelFromXp(2999)).toMatchObject({ level: 7, name: '하키 어르신', percent: 99, toNext: 1 });
    expect(levelFromXp(3000)).toMatchObject({ level: 8, name: '하키 선인', percent: 100, max: true, nextName: null });
    expect(levelFromXp(3105)).toMatchObject({ level: 8, xp: 3105, max: true });
  });
});

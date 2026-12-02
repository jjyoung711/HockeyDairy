import { expect, type Page } from '@playwright/test';

export const STORAGE_KEY = 'hockey-journal:data:v1';
/** 시연 기준일: 2026년 11월 27일(금) 오전 10시, 서울 */
export const FIXED_NOW = new Date('2026-11-27T10:00:00+09:00');

export interface SeedTeam {
  id: string;
  name: string;
  color: string;
  defaultMinutes: number;
  active: boolean;
  createdAt: string;
}

const stamp = '2026-10-01T00:00:00.000Z';

export const TEAM_A: SeedTeam = { id: 'team-a', name: '블랙핑크', color: '#257de0', defaultMinutes: 90, active: true, createdAt: stamp };
export const TEAM_B: SeedTeam = { id: 'team-b', name: '화이트베어스', color: '#f47230', defaultMinutes: 60, active: true, createdAt: stamp };

export function appData(records: unknown[] = [], teams: SeedTeam[] = [TEAM_A, TEAM_B]) {
  return { schemaVersion: 1, onboarded: true, user: { name: '유정수' }, teams, records };
}

let sequence = 0;
export function training(date: string, teamId: string, totalMinutes: number, skillMinutes: Record<string, number> = {}) {
  sequence += 1;
  const time = `${date}T0${sequence % 9}:00:00.000Z`;
  return { id: `seed-${sequence}`, kind: 'training', date, teamId, totalMinutes, skillMinutes, memo: '', createdAt: time, updatedAt: time };
}

export function game(date: string, teamId: string, opponentName: string, myScore: number, opponentScore: number, totalMinutes = 60) {
  sequence += 1;
  const time = `${date}T0${sequence % 9}:00:00.000Z`;
  return { id: `seed-${sequence}`, kind: 'match', date, teamId, totalMinutes, opponentName, myScore, opponentScore, memo: '', createdAt: time, updatedAt: time };
}

export async function fixClock(page: Page): Promise<void> {
  await page.clock.setFixedTime(FIXED_NOW);
}

/** 앱을 열기 전에 저장소에 데이터를 넣는다. (한 번만, 새로고침해도 다시 넣지 않음) */
export async function seed(page: Page, data: unknown): Promise<void> {
  await fixClock(page);
  await page.goto('/favicon.png');
  await page.evaluate(([key, value]) => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem(key, value);
    // 넣어 둔 팀 시간(블랙핑크 90분 등)을 그대로 쓰도록, 한 번만 하는 팀 시간 맞추기는 이미 했다고 둔다
    localStorage.setItem('hockey-journal:preset-minutes:v1', '1');
  }, [STORAGE_KEY, JSON.stringify(data)] as const);
}

export async function readData(page: Page): Promise<{ user: { name: string }; teams: SeedTeam[]; records: Array<Record<string, unknown>>; onboarded: boolean }> {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), STORAGE_KEY);
}

export async function historyLength(page: Page): Promise<number> {
  return page.evaluate(() => window.history.length);
}

export function search(page: Page): URLSearchParams {
  return new URL(page.url()).searchParams;
}

export async function expectPath(page: Page, pathAndQuery: string): Promise<void> {
  await expect.poll(() => {
    const url = new URL(page.url());
    return `${url.pathname}${url.search}`;
  }).toBe(pathAndQuery);
}

export async function noHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const scroller = document.querySelector('.app-scroll') as HTMLElement | null;
    return {
      doc: document.documentElement.scrollWidth - window.innerWidth,
      main: scroller ? scroller.scrollWidth - scroller.clientWidth : 0,
    };
  });
  expect(overflow.doc).toBeLessThanOrEqual(0);
  expect(overflow.main).toBeLessThanOrEqual(0);
}

export const editor = (page: Page) => page.getByTestId('record-editor');
export const daySheet = (page: Page) => page.getByTestId('day-sheet');

export async function openDay(page: Page, date: string): Promise<void> {
  // 칩(팀 아이콘)을 누르면 팀 이름이 뜨므로, 날짜 숫자 쪽(칸 왼쪽 위)을 눌러 그날 목록을 연다
  await page.locator(`[data-date="${date}"] .cal-cell-hit`).click({ position: { x: 8, y: 8 } });
  await expect(daySheet(page)).toBeVisible();
}

/** 기술 체크 → 자동으로 펼쳐진 시간 선택기에서 빠른 선택 */
/** 기록 화면의 '시간도 적기'를 켠다 (기본은 체크만) */
export async function turnOnSkillTimes(page: Page): Promise<void> {
  const toggle = page.getByRole('switch', { name: '시간도 적기' });
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
}

export async function allocateSkill(page: Page, skillId: string, quickLabel: string): Promise<void> {
  await page.locator(`label[for="skill-${skillId}"]`).click();
  const row = page.locator(`[data-skill="${skillId}"]`);
  await row.locator('.dp-panel').getByRole('button', { name: quickLabel, exact: true }).click();
  await expect(row.locator('.dp-panel')).toHaveCount(0);
}

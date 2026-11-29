import { expect, test } from '@playwright/test';
import { expectPath, fixClock, readData } from './helpers';

// 휴대폰 한글 입력: 마지막 글자가 아직 조합 중일 때 바로 버튼을 눌러도 그 탭이 버튼에 닿고, 조합 중이던 글자까지 저장된다.
test.use({ hasTouch: true, isMobile: true });

test('한글 조합 중에 바로 팀 추가·시작하기·저장을 눌러도 동작한다', async ({ page, context }) => {
  await fixClock(page);
  const cdp = await context.newCDPSession(page);
  const compose = async (selector: string, done: string, composing: string) => {
    await page.locator(selector).tap();
    await cdp.send('Input.insertText', { text: done });
    await cdp.send('Input.imeSetComposition', { text: composing, selectionStart: 1, selectionEnd: 1 });
  };
  await page.goto('/favicon.png');
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.goto('/onboarding/name');
  await page.waitForSelector('[data-testid="onboarding-name"], input');

  await compose('input', '정지', '영');
  await page.getByRole('button', { name: '다음' }).tap();
  await expectPath(page, '/onboarding/teams');

  // 선택지 + 직접 입력한 팀(조합 중) → 팀 추가
  await page.getByRole('group', { name: '팀 이름 선택지' }).getByRole('button', { name: '블랙핑크' }).tap();
  await page.getByRole('button', { name: '팀 추가' }).tap();
  await compose('#onboarding-team-name', '썬더볼', '트');
  await page.getByRole('button', { name: '팀 추가' }).tap();
  await expect(page.locator('#onboarding-team-list-title')).toHaveText('등록한 팀 2개');
  await expect(page.locator('#onboarding-team-name')).toHaveValue('');

  // 조합 중에 바로 시작하기
  await compose('#onboarding-team-name', '레드윙', '즈');
  await page.getByRole('button', { name: '시작하기' }).tap();
  await expectPath(page, '/calendar?month=2026-11');
  const data = await readData(page);
  expect(data.user.name).toBe('정지영');
  expect(data.teams.map((team) => team.name)).toEqual(['블랙핑크', '썬더볼트', '레드윙즈']);

  // 팀 관리 시트에서 조합 중에 저장
  await page.goto('/settings/teams?panel=team&teamId=new');
  await compose('#team-editor-name', '아이언맨', '스');
  await page.getByTestId('team-editor').getByRole('button', { name: '저장' }).tap();
  await expectPath(page, '/settings/teams');
  expect((await readData(page)).teams.map((team) => team.name)).toContain('아이언맨스');
});

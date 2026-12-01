import { expect, test } from '@playwright/test';
import { appData, seed } from './helpers';

/** 손가락 끌기 (CDP 터치) */
test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
test('휴대폰: 손가락으로 경기 버튼을 누른 채 끌면 지나간 줄이 모두 경기로, 끌다 화면 아래에 닿으면 저절로 넘어간다', async ({ page }) => {
  await seed(page, appData([]));
  await page.goto('/settings/import');
  await page.locator('#import-text').fill(['2025/3/3 노래대회 1시간 30분 [확인]', '2025/3/4 영어말하기 대회 1시간 30분 [확인]', '2025/3/5 목동 링크 1시간 30분 [확인]', '2025/3/6 친선 경기 1시간 [확인]'].join('\n'));
  const preview = page.getByTestId('import-preview');
  await preview.locator('[data-line="2"]').evaluate((element) => element.scrollIntoView({ block: 'center' }));
  const from = (await preview.locator('[data-line="1"]').getByRole('radio', { name: '경기' }).boundingBox())!;
  const to = (await preview.locator('[data-line="4"]').getByRole('radio', { name: '경기' }).boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const x = from.x + from.width / 2;
  const y0 = from.y + from.height / 2;
  const y1 = to.y + to.height / 2;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
  for (let i = 1; i <= 8; i += 1) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + ((y1 - y0) * i) / 8 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  for (const line of [1, 2, 3, 4]) await expect(preview.locator(`[data-line="${line}"]`).getByRole('radio', { name: '경기' })).toHaveAttribute('aria-checked', 'true');
});

test('휴대폰: 끌다가 화면 아래 끝에 손가락을 두면 목록이 저절로 내려가며 계속 골라진다', async ({ page }) => {
  await seed(page, appData([]));
  await page.goto('/settings/import');
  const lines = Array.from({ length: 30 }, (_, index) => `2025/4/${index + 1} 노래대회 ${index + 1} [확인]`);
  await page.locator('#import-text').fill(lines.join('\n'));
  const preview = page.getByTestId('import-preview');
  await preview.locator('[data-line="1"]').evaluate((element) => element.scrollIntoView({ block: 'center' }));
  const scrollTop = () =>
    page.evaluate(() => {
      let node: HTMLElement | null = document.querySelector('[data-testid="import-preview"]');
      for (node = node?.parentElement ?? null; node; node = node.parentElement) {
        const overflow = getComputedStyle(node).overflowY;
        if ((overflow === 'auto' || overflow === 'scroll') && node.scrollHeight > node.clientHeight) return node.scrollTop;
      }
      return document.scrollingElement?.scrollTop ?? 0;
    });
  const before = await scrollTop();
  const start = (await preview.locator('[data-line="1"]').getByRole('radio', { name: '훈련' }).boundingBox())!;
  const x = start.x + start.width / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: start.y + start.height / 2 }] });
  // 화면 아래 끝으로 끌고 잠깐 대고 있기
  for (let i = 1; i <= 6; i += 1) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: start.y + ((830 - start.y) * i) / 6 }] });
  await page.waitForTimeout(1500);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  expect(await scrollTop()).toBeGreaterThan(before + 50);
  const picked = await preview.locator('[data-choice="training"]').count();
  expect(picked).toBeGreaterThan(15);
});

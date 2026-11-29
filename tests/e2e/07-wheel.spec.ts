import { expect, test } from '@playwright/test';
import { appData, editor, noHorizontalOverflow, seed, turnOnSkillTimes } from './helpers';

test('원통형 휠: 손가락 스크롤(터치 제스처)·마우스 휠·키보드로 선택하고 가운데에 맞춘다', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await seed(page, appData());
  await page.goto('/calendar?month=2026-11&panel=record&date=2026-11-27&recordId=new');
  await page.getByRole('radio', { name: '블랙핑크' }).click();
  const trigger = page.locator('#record-total-time');
  await trigger.click();
  const minutes = page.getByRole('spinbutton', { name: '총 운동 시간 분' });
  const hours = page.getByRole('spinbutton', { name: '총 운동 시간 시간' });
  await expect(minutes).toHaveAttribute('aria-valuenow', '30');
  await noHorizontalOverflow(page);
  // 펼칠 때 시트가 부드럽게 스크롤되므로 멈춘 뒤 위치를 잰다
  await page.waitForTimeout(600);

  // 1) 터치 스크롤: 크롬 DevTools 프로토콜로 손가락 터치(시작·이동·끝)를 입력
  const box = await minutes.boundingBox();
  if (!box) throw new Error('wheel not visible');
  const cdp = await page.context().newCDPSession(page);
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height / 2);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let index = 1; index <= 12; index += 1) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - index * 10 }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect
    .poll(async () => Number(await minutes.getAttribute('aria-valuenow')), { timeout: 4000 })
    .toBeGreaterThan(30);
  await page.waitForTimeout(400);
  const settled = Number(await minutes.getAttribute('aria-valuenow'));
  const snapped = await minutes.evaluate((el) => el.scrollTop % 40);
  expect(snapped).toBeLessThan(1);
  await expect(trigger).toContainText(`${settled}분`);

  // 2) 마우스 휠 한 칸 = 한 단계
  await hours.hover();
  await page.mouse.wheel(0, 100);
  await expect(trigger).toContainText('2시간');

  // 3) 키보드
  await minutes.focus();
  await minutes.press('Home');
  await expect(trigger).toContainText('0분');
  await minutes.press('ArrowUp');
  await expect(trigger).toContainText('1분');

  // 휠은 브라우저 기본 숫자 입력창이 아니다
  await expect(editor(page).locator('input[type="number"]')).toHaveCount(0);
});

test('기술 시간은 시·분 휠로 60분 이상도 고를 수 있고 행에는 합산한 분으로 표시', async ({ page }) => {
  await seed(page, appData());
  await page.goto('/calendar?month=2026-11&panel=record&date=2026-11-27&recordId=new');
  await page.getByRole('radio', { name: '블랙핑크' }).click();
  await page.locator('#record-total-time').click();
  await page.getByRole('spinbutton', { name: '총 운동 시간 시간' }).focus();
  await page.getByRole('spinbutton', { name: '총 운동 시간 시간' }).press('ArrowUp');
  await page.getByRole('button', { name: '완료' }).click();
  await expect(page.locator('#record-total-time')).toContainText('2시간');

  await turnOnSkillTimes(page);
  await page.locator('label[for="skill-goalie"]').click();
  const hours = page.getByRole('spinbutton', { name: '골리 시간 시간' });
  const minutes = page.getByRole('spinbutton', { name: '골리 시간 분' });
  await hours.focus();
  await hours.press('ArrowUp');
  await minutes.focus();
  for (let index = 0; index < 5; index += 1) await minutes.press('ArrowUp');
  await expect(page.locator('#skill-time-goalie')).toContainText('65분');
  await page.locator('[data-skill="goalie"]').getByRole('button', { name: '완료' }).click();
  await expect(page.getByTestId('summary-allocated')).toHaveText('65분');
  await expect(page.getByTestId('summary-unclassified')).toHaveText('85분');
});

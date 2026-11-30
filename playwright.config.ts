import { defineConfig, devices } from '@playwright/test';

/**
 * 모바일 크롬 기준 E2E.
 * 이미 설치된 크롬을 쓰려면 PLAYWRIGHT_CHROME_PATH=/path/to/chrome 을 지정한다.
 * (없으면 `npx playwright install chromium` 후 실행)
 */
const executablePath = process.env.PLAYWRIGHT_CHROME_PATH;

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: { timeout: 7_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    userAgent: devices['Pixel 7'].userAgent,
    viewport: { width: 375, height: 760 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'ko-KR',
    // UTC보다 9시간 빠른 시간대에서도 날짜가 밀리지 않는지 함께 확인
    timezoneId: 'Asia/Seoul',
    launchOptions: executablePath ? { executablePath, args: ['--no-sandbox'] } : {},
  },
  webServer: {
    command: 'VITE_CALENDAR_PROXY=/api/calendar npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: true,
    timeout: 180_000,
  },
});

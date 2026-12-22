import { defineConfig, devices } from '@playwright/test';

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    baseURL,
    locale: 'ru-RU',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npm run build && npm run start -- -p ${PORT}`,
    url: baseURL,
    timeout: 180_000,
    // Чужой сервер не переиспользуем: проверяем именно свежую сборку.
    reuseExistingServer: false,
    // Страховка: даже без подмены в тесте запрос не дойдет до настоящей модели.
    env: { ANTHROPIC_API_KEY: 'e2e-fake-key', ANTHROPIC_BASE_URL: 'http://127.0.0.1:9' },
  },
});

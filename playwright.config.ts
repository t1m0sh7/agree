import { defineConfig, devices } from '@playwright/test';

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;
// E2E_ACCOUNTS=1: сборка со входом и аудио, в ней только accounts.spec.ts. База вымышленная, ее отвечает сам тест.
const withAccounts = Boolean(process.env.E2E_ACCOUNTS);

export default defineConfig({
  testDir: './e2e',
  ...(withAccounts ? { testMatch: 'accounts.spec.ts' } : { testIgnore: 'accounts.spec.ts' }),
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    baseURL,
    locale: 'ru-RU',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    // Обычный запуск только в Chromium. Все браузеры: E2E_ALL_BROWSERS=1 npm run test:e2e
    ...(process.env.E2E_ALL_BROWSERS
      ? [
          { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
          { name: 'webkit', use: { ...devices['Desktop Safari'] } },
        ]
      : []),
  ],
  webServer: {
    command: 'npm run build && node e2e/serve.mjs',
    url: baseURL,
    timeout: 180_000,
    // Чужой сервер не переиспользуем: проверяем именно свежую сборку.
    reuseExistingServer: false,
    // Страховка: даже без подмены в тесте запрос не дойдет до настоящей модели.
    env: {
      PORT: String(PORT),
      HOSTNAME: 'localhost',
      ANTHROPIC_API_KEY: 'e2e-fake-key',
      ANTHROPIC_BASE_URL: 'http://127.0.0.1:9',
      // Пустые, а не удаленные: заданную переменную Next не берет из .env.local. Живая база не участвует.
      NEXT_PUBLIC_SUPABASE_URL: withAccounts ? 'https://e2e.supabase.test' : '',
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: withAccounts ? 'e2e-fake-key' : '',
      SUPABASE_SECRET_KEY: '',
      ELEVENLABS_API_KEY: '',
      NEXT_PUBLIC_AUDIO_ENABLED: withAccounts ? '1' : '',
    },
  },
});

import { test as base, expect } from '@playwright/test';
import { SummaryPage } from './summary-page';

// Сборка со входом и аудио: E2E_ACCOUNTS=1 npm run test:e2e. Настоящей базы нет, за нее отвечает тест.

const test = base.extend<{ app: SummaryPage }>({
  app: async ({ page }, provide) => {
    await page.route('https://e2e.supabase.test/**', (route) => route.fulfill({ json: [] }));
    await provide(new SummaryPage(page));
  },
});

test.use({
  hasTouch: true,
  isMobile: async ({ browserName }, provide) => provide(browserName !== 'firefox'), // Firefox этого не умеет
  viewport: { width: 390, height: 844 },
});

for (const who of ['гость', 'вошедший']) {
  test(`${who}: в меню скрепки аудио, «только после входа» видит лишь гость, меню на экране`, async ({ app, page }) => {
    if (who === 'вошедший') {
      await page.addInitScript(() => {
        const part = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '');
        const expires_at = Math.floor(Date.now() / 1000) + 3600;
        const user = { id: '00000000-0000-4000-8000-000000000001', email: 'e2e@example.com', aud: 'authenticated' };
        const access_token = `${part({ alg: 'HS256' })}.${part({ sub: user.id, exp: expires_at })}.e2e`;
        localStorage.setItem(
          'sb-e2e-auth-token',
          JSON.stringify({ access_token, refresh_token: 'e2e', token_type: 'bearer', expires_in: 3600, expires_at, user }),
        );
      });
      await app.open();
      await page.goto('/account');
      await expect(page.getByText('e2e@example.com').first()).toBeVisible(); // вход и правда виден приложению
      await page.goto('/');
    } else await app.open();

    for (const [width, height] of [
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width, height });
      await app.clip.tap();
      await app.expectAttachMenu(true);
      await expect(app.attachMenu).toContainText('mp3, m4a, wav, ogg, webm');
      await expect(app.attachMenu.getByText('только после входа')).toHaveCount(who === 'гость' ? 1 : 0);
      await app.expectAttachMenuFits();
      await app.clip.tap();
      await app.expectAttachMenu(false);
    }
  });
}

import { afterEach, expect, it, vi } from 'vitest';
import { requestSummary } from '@/lib/client/request-summary';

const RATE_LIMITED = 'Сейчас слишком много запросов. Подождите несколько минут и попробуйте еще раз';

afterEach(() => vi.unstubAllGlobals());

// Vercel Firewall отвечает раньше нашего роута и не знает нашего формата ошибки.
it.each([
  ['HTML', '<html><body>Too Many Requests</body></html>'],
  ['чужой JSON', '{"error":{"code":"429","message":"Too Many Requests"}}'],
  ['пустое тело', ''],
])('429 не в нашем формате (%s): то же сообщение, что у rate_limited', async (_name, body) => {
  vi.stubGlobal('fetch', async () => new Response(body, { status: 429 }));
  expect(await requestSummary('Привет')).toEqual({ ok: false, message: RATE_LIMITED });
});

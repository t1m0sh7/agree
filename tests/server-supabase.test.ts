import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as deleteAccount } from '@/app/api/account/delete/route';
import { takeAttempt } from '@/lib/server/limits';
import { resetMemoryLimit } from '@/lib/server/memory-limit';

// Подменяем только сеть: клиент Supabase настоящий.
const USER = '00000000-0000-4000-8000-000000000001';
const fetchMock = vi.fn<typeof fetch>();
let replies: Record<string, () => Response>;

const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => String(url).includes(path));
const sent = (path: string) => JSON.parse(String(calls(path)[0][1]?.body));
const request = (headers: Record<string, string> = {}) =>
  new Request('http://localhost/api', { method: 'POST', headers });

beforeEach(() => {
  resetMemoryLimit();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://demo.supabase.co');
  vi.stubEnv('SUPABASE_SECRET_KEY', 'secret-for-tests');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  replies = {
    '/auth/v1/user': () => Response.json({ code: 'bad_jwt', message: 'invalid' }, { status: 403 }),
    '/rpc/take_summary': () => Response.json('ok'),
    '/rpc/return_summary': () => new Response(null, { status: 204 }),
    '/rpc/must_transfer_team': () => Response.json(false),
    '/auth/v1/admin/users/': () => Response.json({}),
  };
  fetchMock.mockReset().mockImplementation(async (url) => {
    const path = Object.keys(replies).find((part) => String(url).includes(part));
    if (!path) throw new Error(`лишний запрос ${url}`);
    return replies[path]();
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const signedIn = () => (replies['/auth/v1/user'] = () => Response.json({ id: USER, email: 'a@x.ru' }));

describe('takeAttempt', () => {
  it('без ключей Supabase пропускает и никуда не ходит', async () => {
    vi.stubEnv('SUPABASE_SECRET_KEY', '');
    expect((await takeAttempt(request())).denied).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('гость: 3 в день, адрес уходит только хешем', async () => {
    await takeAttempt(request({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' }));
    // Гостям доступно 60 из 100 общих разборов: отключить вход для своих они не могут.
    expect(sent('take_summary')).toMatchObject({ p_limit: 3, p_total_limit: 60, p_subject: expect.stringMatching(/^ip:[0-9a-f]{64}$/) });
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('203.0.113.7');
  });

  it('вошедший: 20 в день на аккаунт', async () => {
    signedIn();
    await takeAttempt(request({ authorization: 'Bearer good' }));
    expect(sent('take_summary')).toMatchObject({ p_limit: 20, p_total_limit: 100, p_subject: `user:${USER}` });
  });

  it('поддельный токен: лимит гостя', async () => {
    await takeAttempt(request({ authorization: 'Bearer fake' }));
    expect(sent('take_summary').p_limit).toBe(3);
  });

  it('отказы', async () => {
    replies['/rpc/take_summary'] = () => Response.json('subject');
    expect((await takeAttempt(request())).denied).toBe('guest_limit');
    signedIn();
    expect((await takeAttempt(request({ authorization: 'Bearer good' }))).denied).toBe('user_limit');
    replies['/rpc/take_summary'] = () => Response.json('total');
    expect((await takeAttempt(request())).denied).toBe('service_limit');
  });

  describe('база не отвечает: считаем в памяти', () => {
    const from = (ip: string) => takeAttempt(request({ 'x-real-ip': ip }));
    beforeEach(() => {
      replies['/rpc/take_summary'] = () => Response.json({ message: 'boom', code: '25006' }, { status: 500 });
    });

    it('5 разборов в час с адреса, остальным не мешает', async () => {
      vi.useFakeTimers({ now: new Date('2026-12-24T10:00:00Z') });
      for (let i = 0; i < 5; i++) expect((await from('203.0.113.7')).denied).toBeNull();
      expect((await from('203.0.113.7')).denied).toBe('rate_limited');
      expect((await from('203.0.113.8')).denied).toBeNull();
      vi.setSystemTime(new Date('2026-12-24T11:00:00Z'));
      expect((await from('203.0.113.7')).denied).toBeNull();
    });

    it('всего 30 в час на экземпляр', async () => {
      for (let i = 0; i < 30; i++) expect((await from(`203.0.113.${i}`)).denied).toBeNull();
      expect((await from('203.0.113.99')).denied).toBe('rate_limited');
    });

    it('возврат уменьшает и общий счет экземпляра', async () => {
      for (let i = 0; i < 40; i++) await (await from(`203.0.113.${i}`)).giveBack();
      expect((await from('203.0.113.99')).denied).toBeNull();
    });

    it('возвращенная попытка снова доступна', async () => {
      for (let i = 0; i < 4; i++) await from('203.0.113.7');
      await (await from('203.0.113.7')).giveBack();
      expect((await from('203.0.113.7')).denied).toBeNull();
    });

    it('сбой проверки токена тоже считает в памяти и пишет в лог без личных данных', async () => {
      replies['/auth/v1/user'] = () => Response.json({ message: 'a@x.ru' }, { status: 500 });
      await takeAttempt(request({ authorization: 'Bearer good', 'x-real-ip': '203.0.113.7' }));
      expect(calls('take_summary')).toHaveLength(0);
      const log = JSON.stringify(vi.mocked(console.error).mock.calls);
      expect(log).toContain('500');
      expect(log).not.toMatch(/a@x\.ru|good|203\.0/);
    });
  });

  it('IPv6 считает по сети /64, IPv4 по адресу', async () => {
    const subject = async (ip: string) => {
      fetchMock.mockClear();
      await takeAttempt(request({ 'x-real-ip': ip }));
      return sent('take_summary').p_subject;
    };
    const home = await subject('2001:db8:1:2::1');
    expect(await subject('2001:0DB8:0001:0002:aaaa:bbbb:cccc:dddd')).toBe(home);
    expect(await subject('2001:db8:1:3::1')).not.toBe(home);
    expect(await subject('::1')).not.toBe(home);
    expect(await subject('::ffff:203.0.113.7')).toBe(await subject('203.0.113.7'));
    expect(await subject('::ffff:203.0.113.8')).not.toBe(await subject('203.0.113.7'));
  });

  it('возвращает попытку тому же, кто ее занял', async () => {
    const { giveBack } = await takeAttempt(request({ 'x-real-ip': '203.0.113.7' }));
    await giveBack();
    // Вместе с общей: иначе сбой модели выжег бы дневной лимит всему сайту.
    expect(sent('return_summary')).toEqual({ p_subject: sent('take_summary').p_subject, p_total: 'total' });
  });
});

describe('POST /api/account/delete', () => {
  it('без токена и с поддельным токеном: 401, ничего не удаляет', async () => {
    expect((await deleteAccount(request())).status).toBe(401);
    expect((await deleteAccount(request({ authorization: 'Bearer fake' }))).status).toBe(401);
    expect(calls('/admin/users')).toHaveLength(0);
  });

  it('Supabase не отвечает: 500, а не совет войти еще раз', async () => {
    replies['/auth/v1/user'] = () => Response.json({ message: 'down' }, { status: 503 });
    expect((await deleteAccount(request({ authorization: 'Bearer good' }))).status).toBe(500);
    expect(console.error).toHaveBeenCalled();
    expect(calls('/admin/users')).toHaveLength(0);
  });

  it('удаляет только владельца токена', async () => {
    signedIn();
    expect((await deleteAccount(request({ authorization: 'Bearer good' }))).status).toBe(204);
    const deleted = calls('/admin/users').filter(([, init]) => init?.method === 'DELETE');
    expect(deleted.map(([url]) => String(url))).toEqual([`https://demo.supabase.co/auth/v1/admin/users/${USER}`]);
  });

  it('последний владелец команды: 409, аккаунт цел', async () => {
    signedIn();
    replies['/rpc/must_transfer_team'] = () => Response.json(true);
    const response = await deleteAccount(request({ authorization: 'Bearer good' }));
    expect(response.status).toBe(409);
    expect((await response.json()).error.message).toMatch(/передайте права/);
    expect(calls('/admin/users')).toHaveLength(0);
  });

  it('без ключей: 503; сбой базы: 500 без подробностей', async () => {
    signedIn();
    replies['/auth/v1/admin/users/'] = () => Response.json({ message: 'db secret detail' }, { status: 500 });
    const failed = await deleteAccount(request({ authorization: 'Bearer good' }));
    expect(failed.status).toBe(500);
    expect(await failed.text()).not.toContain('detail');
    vi.stubEnv('SUPABASE_SECRET_KEY', '');
    expect((await deleteAccount(request())).status).toBe(503);
  });
});

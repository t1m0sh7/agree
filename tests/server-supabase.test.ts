import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as deleteAccount } from '@/app/api/account/delete/route';
import { takeAttempt } from '@/lib/server/limits';

// Подменяем только сеть: клиент Supabase настоящий.
const USER = '00000000-0000-4000-8000-000000000001';
const fetchMock = vi.fn<typeof fetch>();
let replies: Record<string, () => Response>;

const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => String(url).includes(path));
const sent = (path: string) => JSON.parse(String(calls(path)[0][1]?.body));
const request = (headers: Record<string, string> = {}) =>
  new Request('http://localhost/api', { method: 'POST', headers });

beforeEach(() => {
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
    expect(sent('take_summary')).toMatchObject({ p_limit: 3, p_subject: expect.stringMatching(/^ip:[0-9a-f]{64}$/) });
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('203.0.113.7');
  });

  it('вошедший: 20 в день на аккаунт', async () => {
    signedIn();
    await takeAttempt(request({ authorization: 'Bearer good' }));
    expect(sent('take_summary')).toMatchObject({ p_limit: 20, p_subject: `user:${USER}` });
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

  it('база не отвечает: разбор не блокируем', async () => {
    replies['/rpc/take_summary'] = () => Response.json({ message: 'boom' }, { status: 500 });
    expect((await takeAttempt(request())).denied).toBeNull();
  });

  it('возвращает попытку тому же, кто ее занял', async () => {
    const { giveBack } = await takeAttempt(request({ 'x-real-ip': '203.0.113.7' }));
    await giveBack();
    expect(sent('return_summary').p_subject).toBe(sent('take_summary').p_subject);
  });
});

describe('POST /api/account/delete', () => {
  it('без токена и с поддельным токеном: 401, ничего не удаляет', async () => {
    expect((await deleteAccount(request())).status).toBe(401);
    expect((await deleteAccount(request({ authorization: 'Bearer fake' }))).status).toBe(401);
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

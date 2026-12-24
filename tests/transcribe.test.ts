import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/transcribe/route';
import { MAX_AUDIO_BYTES, transcribeResponseSchema } from '@/lib/schema';
import { detectAudio } from '@/lib/server/audio';

// Подменяем только сеть: ElevenLabs и Supabase. Платных запросов здесь нет.
const fetchMock = vi.fn<typeof fetch>();
let replies: Record<string, (init?: RequestInit) => Response | Promise<Response>>;
const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => String(url).includes(path));
const rpc = (name: string) => calls(name).map(([, init]) => JSON.parse(String(init?.body)));

const bytes = (text: string, size = 64) => {
  const result = new Uint8Array(size);
  result.set([...text].map((char) => char.charCodeAt(0)));
  return result;
};
const MP3 = bytes('ID3\x04');
const word = (text: string, speaker_id: string | null, type = 'word') => ({ text, speaker_id, type });

function send(body: BodyInit | null = MP3, headers: Record<string, string> = {}, signal?: AbortSignal) {
  const init = { method: 'POST', headers: { authorization: 'Bearer anna', ...headers }, body, signal, duplex: 'half' };
  return POST(new Request('http://localhost/api/transcribe', init as RequestInit));
}

/** Тело, которое отдает куски по 1 МБ и помнит, сколько прочитали. */
function stream(megabytes: number) {
  const state = { read: 0 };
  const body = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        if (state.read >= megabytes) return controller.close();
        state.read += 1;
        controller.enqueue(state.read === 1 ? bytes('ID3', 1024 * 1024) : new Uint8Array(1024 * 1024));
      },
    },
    { highWaterMark: 0 },
  );
  return { body, state };
}

async function expectError(response: Response, status: number, code: string) {
  expect(response.status).toBe(status);
  expect(await response.json()).toEqual({ error: { code, message: expect.stringMatching(/^[А-ЯЁ].*[^.]$/) } });
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://demo.supabase.co');
  vi.stubEnv('SUPABASE_SECRET_KEY', 'secret-for-tests');
  vi.stubEnv('ELEVENLABS_API_KEY', 'eleven-for-tests');
  vi.spyOn(console, 'error').mockReset().mockImplementation(() => {});
  replies = {
    // Токен и есть имя: anna, boris, vera. Остальные недействительны.
    '/auth/v1/user': (init) => {
      const token = new Headers(init?.headers).get('authorization')?.slice(7) ?? '';
      return ['anna', 'boris', 'vera'].includes(token)
        ? Response.json({ id: token })
        : Response.json({ code: 'bad_jwt', message: 'bad' }, { status: 403 });
    },
    '/rpc/take_summary': () => Response.json('ok'),
    '/rpc/return_summary': () => new Response(null, { status: 204 }),
    'api.elevenlabs.io': () => Response.json({ words: [word('Привет', 'speaker_0')] }),
  };
  fetchMock.mockReset().mockImplementation(async (url, init) => {
    const path = Object.keys(replies).find((part) => String(url).includes(part));
    if (!path) throw new Error(`лишний запрос ${url}`);
    return replies[path](init);
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('успех', () => {
  it('возвращает разговор построчно, говорящих нумерует по порядку', async () => {
    replies['api.elevenlabs.io'] = () =>
      Response.json({
        words: [
          word('Аня,', 'speaker_3'), word(' ', 'speaker_3', 'spacing'), word('сделаешь?', 'speaker_3'),
          word('(смех)', 'speaker_3', 'audio_event'), word(' ', null, 'spacing'),
          word('Да', 'speaker_0'), word(' ', 'speaker_0', 'spacing'), word('Спасибо', 'speaker_3'),
        ],
      });
    const response = await send();
    expect(response.status).toBe(200);
    expect(transcribeResponseSchema.parse(await response.json())).toEqual({
      transcript: 'Спикер 1: Аня, сделаешь?\nСпикер 2: Да\nСпикер 1: Спасибо',
      notice: null,
    });
    expect(rpc('return_summary')).toHaveLength(0);
  });

  it('отправляет Scribe v3 сам файл, без имени и типа от клиента', async () => {
    await send(MP3, { 'content-type': 'text/html', 'content-disposition': 'attachment; filename="secret-name.mp3"' });
    const [[url, init]] = calls('api.elevenlabs.io');
    expect(url).toBe('https://api.elevenlabs.io/v1/speech-to-text');
    expect(new Headers(init?.headers).get('xi-api-key')).toBe('eleven-for-tests');
    const form = await new Response(init?.body, { headers: init?.headers }).formData(); // разбирает и проверяет формат
    expect([form.get('model_id'), form.get('diarize'), form.get('tag_audio_events')]).toEqual(['scribe_v3', 'true', 'false']);
    const file = form.get('file') as File;
    expect([file.name, file.type]).toEqual(['audio', 'audio/mpeg']);
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(MP3);
  });

  it('длинную расшифровку обрезает и говорит об этом', async () => {
    replies['api.elevenlabs.io'] = () => Response.json({ words: Array(30_000).fill(word('слово ', 's')) });
    const { transcript, notice } = await (await send()).json();
    expect(transcript.length).toBeLessThanOrEqual(100_000);
    expect(transcript).toMatch(/слово$/);
    expect(notice).toMatch(/только начало/);
  });
});

describe('до чтения файла', () => {
  async function expectUnread(headers: Record<string, string>, status: number, code: string) {
    const { body, state } = stream(3);
    await expectError(await send(body, headers), status, code);
    expect(state.read).toBe(0);
    expect(calls('api.elevenlabs.io')).toHaveLength(0);
  }

  it.each(['ELEVENLABS_API_KEY', 'SUPABASE_SECRET_KEY'])('нет %s: audio_disabled', async (name) => {
    vi.stubEnv(name, '');
    await expectUnread({}, 503, 'audio_disabled');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(['', 'Bearer fake'])('гость и поддельный токен %j', async (authorization) => {
    await expectUnread({ authorization }, 401, 'unauthorized');
    expect(rpc('take_summary')).toHaveLength(0);
  });

  it('личный и общий лимит, отдельно от разборов', async () => {
    replies['/rpc/take_summary'] = () => Response.json('subject');
    await expectUnread({}, 429, 'audio_user_limit');
    replies['/rpc/take_summary'] = () => Response.json('total');
    await expectUnread({}, 429, 'audio_service_limit');
    expect(rpc('take_summary')[0]).toEqual({ p_subject: 'audio:anna', p_limit: 5, p_total_limit: 10, p_total: 'audio-total' });
    expect(rpc('return_summary')).toHaveLength(0);
  });

  it('база не отвечает: бесплатно не пускаем', async () => {
    replies['/rpc/take_summary'] = () => Response.json({ message: 'down' }, { status: 500 });
    await expectUnread({}, 502, 'audio_failed');
    replies['/auth/v1/user'] = () => Response.json({ message: 'down' }, { status: 503 });
    await expectUnread({}, 502, 'audio_failed');
  });
});

describe('файл', () => {
  it('ровно 25 МБ принимает', async () => {
    expect((await send(stream(25).body)).status).toBe(200);
  });

  it('больше 25 МБ отклоняет по прочитанным байтам, даже если Content-Length врет', async () => {
    const { body, state } = stream(100);
    await expectError(await send(body, { 'content-length': '10' }), 413, 'audio_too_large');
    expect(state.read).toBeLessThan(30);
    expect(MAX_AUDIO_BYTES).toBe(25 * 1024 * 1024);
    expect(calls('api.elevenlabs.io')).toHaveLength(0);
    expect(rpc('return_summary')).toEqual([{ p_subject: 'audio:anna', p_total: 'audio-total' }]);
  });

  it.each([
    ['mp3 с ID3', bytes('ID3'), 'audio/mpeg'],
    ['mp3 без ID3', bytes('\xff\xfb\x90'), 'audio/mpeg'],
    ['m4a', bytes('\0\0\0\x20ftypM4A '), 'audio/mp4'],
    ['m4a с телефона', bytes('\0\0\0\x18ftypmp42'), 'audio/mp4'],
    ['wav', bytes('RIFF\x24\0\0\0WAVE'), 'audio/wav'],
    ['ogg', bytes('OggS'), 'audio/ogg'],
    ['webm', bytes('\x1a\x45\xdf\xa3'), 'audio/webm'],
  ])('узнает %s', (_name, file, type) => {
    expect(detectAudio(file)).toBe(type);
  });

  it.each([
    ['пустой', new Uint8Array()],
    ['программа Windows', bytes('MZ\x90')],
    ['программа Linux', bytes('\x7fELF')],
    ['архив', bytes('PK\x03\x04')],
    ['HTML', bytes('<html><script>')],
    ['SVG', bytes('<svg onload=')],
    ['PDF', bytes('%PDF-1.7')],
    ['картинка HEIC', bytes('\0\0\0\x18ftypheic')],
    ['картинка WebP', bytes('RIFF\x24\0\0\0WEBP')],
    ['AAC без контейнера', bytes('\xff\xf1\x50')],
  ])('%s отклоняет, хотя клиент назвал его mp3', async (_name, file) => {
    await expectError(await send(file, { 'content-type': 'audio/mpeg' }), 415, 'audio_wrong_type');
    expect(calls('api.elevenlabs.io')).toHaveLength(0);
    expect(rpc('return_summary')).toHaveLength(1);
  });
});

describe('одновременные разборы', () => {
  it('одна расшифровка на сервер, отказ попытку не тратит, место освобождается', async () => {
    const finish: (() => void)[] = [];
    replies['api.elevenlabs.io'] = () =>
      new Promise((resolve) => finish.push(() => resolve(Response.json({ words: [word('Да', 's')] }))));
    const as = (name: string) => send(MP3, { authorization: `Bearer ${name}` });

    const anna = as('anna');
    await vi.waitFor(() => expect(finish).toHaveLength(1));
    for (const name of ['anna', 'boris']) await expectError(await as(name), 429, 'audio_busy');
    expect(rpc('take_summary')).toHaveLength(1);

    finish[0]();
    expect((await anna).status).toBe(200);
    const boris = as('boris');
    await vi.waitFor(() => expect(finish).toHaveLength(2));
    finish[1]();
    expect((await boris).status).toBe(200);
  });
});

describe('сбой ElevenLabs', () => {
  it.each([
    [401, 502, 'audio_failed', 1],
    [429, 502, 'audio_failed', 1],
    [503, 502, 'audio_failed', 1],
    [400, 422, 'audio_unreadable', 0], // запись взяли в работу: попытка потрачена
    [422, 422, 'audio_unreadable', 0],
  ])('ответ %i', async (upstream, status, code, returned) => {
    replies['api.elevenlabs.io'] = () => Response.json({ detail: 'слова из записи' }, { status: upstream });
    await expectError(await send(), status, code);
    expect(rpc('return_summary')).toHaveLength(returned);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toMatch(/слова|eleven-for|anna/);
  });

  it('нет связи с ElevenLabs: попытка возвращается', async () => {
    replies['api.elevenlabs.io'] = () => Promise.reject(new TypeError('fetch failed'));
    await expectError(await send(), 502, 'audio_failed');
    expect(rpc('return_summary')).toHaveLength(1);
  });

  it('речи нет', async () => {
    replies['api.elevenlabs.io'] = () => Response.json({ words: [word('(музыка)', null, 'audio_event')] });
    await expectError(await send(), 422, 'audio_no_speech');
  });

  it('непонятный ответ: audio_failed, содержимое в лог не попадает', async () => {
    replies['api.elevenlabs.io'] = () => Response.json({ text: 'слова из записи' });
    await expectError(await send(), 502, 'audio_failed');
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('слова');
  });

  // Настоящий fetch при отмене завершается причиной отмены.
  const hang = (init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(init.signal!.reason));
    });

  it('таймаут отменяет запрос и освобождает место', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      const controller = new AbortController();
      if (ms === 240_000) setTimeout(() => controller.abort(new DOMException('late', 'TimeoutError')), 5);
      return controller.signal;
    });
    const quick = replies['api.elevenlabs.io'];
    replies['api.elevenlabs.io'] = hang;
    await expectError(await send(), 504, 'audio_timeout');
    expect(rpc('return_summary')).toHaveLength(0);
    timeout.mockRestore();
    replies['api.elevenlabs.io'] = quick;
    expect((await send()).status).toBe(200);
  });

  it('загрузка зависла: таймаут, попытка возвращается, место свободно', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      const controller = new AbortController();
      if (ms === 120_000) setTimeout(() => controller.abort(new DOMException('late', 'TimeoutError')), 5);
      return controller.signal;
    });
    await expectError(await send(new ReadableStream({ pull: () => new Promise(() => {}) })), 504, 'audio_upload_timeout');
    expect(calls('api.elevenlabs.io')).toHaveLength(0);
    expect(rpc('return_summary')).toHaveLength(1);
    timeout.mockRestore();
    expect((await send()).status).toBe(200);
  });

  it('загрузка замолчала на 15 секунд: обрываем, попытка возвращается, место свободно', async () => {
    vi.useFakeTimers();
    try {
      let push = () => {};
      const body = new ReadableStream<Uint8Array>({ start: (controller) => void (push = () => controller.enqueue(MP3)) });
      let done = false;
      const response = send(body).finally(() => (done = true));
      await vi.advanceTimersByTimeAsync(14_000);
      push(); // данные пришли: отсчет начинается заново
      await vi.advanceTimersByTimeAsync(14_000);
      expect(done).toBe(false);
      await vi.advanceTimersByTimeAsync(1_100);
      await expectError(await response, 504, 'audio_upload_timeout');
    } finally {
      vi.useRealTimers();
    }
    expect(rpc('return_summary')).toHaveLength(1);
    expect((await send()).status).toBe(200);
  });

  it('человек закрыл страницу: запрос к ElevenLabs отменяется', async () => {
    const page = new AbortController();
    replies['api.elevenlabs.io'] = (init) => {
      setTimeout(() => page.abort(), 5);
      return hang(init);
    };
    await send(MP3, {}, page.signal);
    expect(calls('api.elevenlabs.io')[0][1]?.signal?.aborted).toBe(true);
  });
});

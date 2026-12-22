import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/summarize/route';
import { LlmError } from '@/lib/llm/errors';
import { summarizeMeeting } from '@/lib/llm/summarize';

vi.mock('@/lib/llm/summarize', () => ({ summarizeMeeting: vi.fn() }));

const summarize = vi.mocked(summarizeMeeting);

const answer = {
  summary: 'Команда договорилась выпустить первую версию в пятницу.',
  tasks: [{ title: 'Подготовить макет', assignee: 'Аня', deadline: null }],
};

function send(body: string, headers: Record<string, string> = {}): Promise<Response> {
  return POST(
    new Request('http://localhost/api/summarize', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body,
    }),
  );
}

const sendTranscript = (transcript: unknown) => send(JSON.stringify({ transcript }));

async function expectError(response: Response, status: number, code: string) {
  expect(response.status).toBe(status);
  const body = await response.json();
  expect(body).toEqual({ error: { code, message: expect.stringMatching(/[а-яё]/i) } });
  // Единый стиль с сообщениями клиента: без точки в конце.
  expect(body.error.message).not.toMatch(/\.\s*$/);
  return body.error.message as string;
}

beforeEach(() => {
  summarize.mockReset().mockResolvedValue(answer);
  // Роут может писать ошибки в журнал сервера, в выводе тестов они не нужны.
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('успех', () => {
  it('передает текст модели и возвращает резюме с задачами', async () => {
    const response = await sendTranscript('Аня подготовит макет');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(answer);
    expect(summarize).toHaveBeenCalledTimes(1);
    expect(summarize.mock.calls[0][0]).toBe('Аня подготовит макет');
  });

  it('возвращает пустой список, если задач не было', async () => {
    summarize.mockResolvedValue({ summary: 'Обменялись впечатлениями.', tasks: [] });
    const response = await sendTranscript('Поговорили');

    expect(response.status).toBe(200);
    expect((await response.json()).tasks).toEqual([]);
  });
});

describe('неверный ввод не доходит до модели', () => {
  it.each(['', '   ', '\n\t \r\n', '\u00a0'])('пустой текст %j', async (transcript) => {
    await expectError(await sendTranscript(transcript), 400, 'empty_transcript');
    expect(summarize).not.toHaveBeenCalled();
  });

  it.each(['', 'не json', '{"transcript":'])('не JSON: %j', async (body) => {
    await expectError(await send(body), 400, 'invalid_request');
    expect(summarize).not.toHaveBeenCalled();
  });

  it.each(['{}', 'null', '[]', '"текст"', '{"transcript":42}', '{"transcript":null}', '{"text":"a"}'])(
    'неверная форма: %s',
    async (body) => {
      await expectError(await send(body), 400, 'invalid_request');
      expect(summarize).not.toHaveBeenCalled();
    },
  );
});

// Иначе чужой сайт мог бы отправлять запросы из браузеров своих посетителей (simple request без CORS).
describe('тип содержимого', () => {
  it.each(['text/plain', 'text/plain;application/json', 'application/x-www-form-urlencoded', ''])(
    'отклоняет %j',
    async (type) => {
      const response = await send('{"transcript":"Привет"}', { 'content-type': type });
      await expectError(response, 400, 'invalid_request');
      expect(summarize).not.toHaveBeenCalled();
    },
  );

  it.each(['application/json; charset=utf-8', 'Application/JSON'])('принимает %j', async (type) => {
    const response = await send('{"transcript":"Привет"}', { 'content-type': type });
    expect(response.status).toBe(200);
  });
});

describe('длина текста', () => {
  it('30 000 символов принимает', async () => {
    expect((await sendTranscript('а'.repeat(30_000))).status).toBe(200);
  });

  it('30 001 символ отклоняет', async () => {
    await expectError(await sendTranscript('а'.repeat(30_001)), 413, 'transcript_too_long');
    expect(summarize).not.toHaveBeenCalled();
  });
});

describe('размер тела запроса', () => {
  it('больше 256 КБ отклоняет, не читая тело', async () => {
    const request = new Request('http://localhost/api/summarize', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': String(256 * 1024 + 1) },
      body: '{"transcript":"Привет"}',
    });
    await expectError(await POST(request), 413, 'transcript_too_long');
    expect(request.bodyUsed).toBe(false);
    expect(summarize).not.toHaveBeenCalled();
  });

  // Самые «тяжелые» законные тексты: 30 000 символов, которые в JSON занимают больше всего места.
  it.each([
    ['кириллица', 'а', 60_017],
    ['редкие символы по 3 байта', '한', 90_017],
    ['кавычки', '"', 60_017],
    ['управляющие символы, в JSON по 6 байт', '\u0001', 180_017],
  ])('30 000 символов проходят: %s', async (_name, char, bytes) => {
    const body = JSON.stringify({ transcript: char.repeat(30_000) });
    expect(Buffer.byteLength(body)).toBe(bytes);

    const response = await send(body, { 'content-length': String(bytes) });
    expect(response.status).toBe(200);
  });
});

describe('сбой модели', () => {
  it.each([
    ['rate_limited', 429],
    ['llm_failed', 502],
    ['llm_timeout', 504],
  ] as const)('%s → %i', async (code, status) => {
    summarize.mockRejectedValue(new LlmError(code));
    await expectError(await sendTranscript('Привет'), status, code);
  });

  it('неожиданная ошибка не раскрывает технические детали', async () => {
    summarize.mockRejectedValue(
      new Error('ECONNREFUSED sk-ant-secret at C:\\app\\lib\\llm\\summarize.ts:42'),
    );
    const message = await expectError(await sendTranscript('Привет'), 500, 'internal');

    expect(message).not.toMatch(/ECONNREFUSED|sk-ant|summarize\.ts|Error/);
  });
});

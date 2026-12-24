import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/summarize/route';
import { LlmError, MissingApiKeyError } from '@/lib/llm/errors';
import { summarizeMeeting } from '@/lib/llm/summarize';
import { takeAttempt } from '@/lib/server/limits';

vi.mock('@/lib/llm/summarize', () => ({ summarizeMeeting: vi.fn() }));
vi.mock('@/lib/server/limits', () => ({ GUEST_LIMIT: 3, USER_LIMIT: 20, takeAttempt: vi.fn() }));

const summarize = vi.mocked(summarizeMeeting);
const take = vi.mocked(takeAttempt);
const giveBack = vi.fn(async () => {});

const answer = {
  title: 'Обсуждение планов',
  summary: 'Команда договорилась выпустить первую версию в пятницу.',
  speakers: [{ name: 'Борис', gender: 'male' as const }],
  tasks: [
    { title: 'Подготовить макет', assignee: 'Аня', deadline: null, assignedBy: 'Борис', approach: 'Взять старый макет', dueDate: null, quote: 'Аня подготовит макет' },
  ],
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
  take.mockReset().mockResolvedValue({ denied: null, giveBack });
  giveBack.mockClear();
  // Роут может писать ошибки в журнал сервера, в выводе тестов они не нужны.
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('успех', () => {
  it('передает текст модели и возвращает резюме с задачами', async () => {
    const response = await sendTranscript('Аня подготовит макет');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(answer);
    expect(summarize).toHaveBeenCalledTimes(1);
    expect(summarize).toHaveBeenCalledWith('Аня подготовит макет', null);
  });

  it('передает дату встречи', async () => {
    await send(JSON.stringify({ transcript: 'Привет', meetingDate: '2026-12-24' }));
    expect(summarize).toHaveBeenCalledWith('Привет', '2026-12-24');
  });

  it('возвращает пустой список, если задач не было', async () => {
    summarize.mockResolvedValue({ title: 'Обсуждение планов', summary: 'Обменялись впечатлениями.', speakers: [], tasks: [] });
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

it.each(['2026-02-30', '', '24.12.2026', '0026-12-24', '1999-12-31', 5])('неверная дата встречи %j: просим проверить дату', async (meetingDate) => {
  const message = await expectError(await send(JSON.stringify({ transcript: 'Привет', meetingDate })), 400, 'invalid_meeting_date');
  expect(message).toBe('Проверьте дату встречи');
  expect(summarize).not.toHaveBeenCalled();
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

it('символ NUL до модели не доходит: база не сохранила бы такую встречу', async () => {
  await sendTranscript('При\u0000вет');
  expect(summarize).toHaveBeenCalledWith('Привет', null);
  await expectError(await sendTranscript('\u0000'), 400, 'empty_transcript');
});

it('половинка эмодзи не уходит в модель', async () => {
  await send('{"transcript":"Привет \\ud83d"}');
  expect(summarize).toHaveBeenCalledWith('Привет \ufffd', null);
});

describe('длина текста', () => {
  it('100 000 символов принимает', async () => {
    expect((await sendTranscript('а'.repeat(100_000))).status).toBe(200);
  });

  it('100 001 символ отклоняет', async () => {
    await expectError(await sendTranscript('а'.repeat(100_001)), 413, 'transcript_too_long');
    expect(summarize).not.toHaveBeenCalled();
  });
});

describe('размер тела запроса', () => {
  it('больше 640 КБ отклоняет, не читая тело', async () => {
    const request = new Request('http://localhost/api/summarize', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': String(640 * 1024 + 1) },
      body: '{"transcript":"Привет"}',
    });
    await expectError(await POST(request), 413, 'transcript_too_long');
    expect(request.bodyUsed).toBe(false);
    expect(summarize).not.toHaveBeenCalled();
  });

  // Самые «тяжелые» законные тексты: 100 000 символов, которые в JSON занимают больше всего места.
  it.each([
    ['кириллица', 'а', 200_017],
    ['редкие символы по 3 байта', '한', 300_017],
    ['кавычки', '"', 200_017],
    ['управляющие символы, в JSON по 6 байт', '\u0001', 600_017],
  ])('100 000 символов проходят: %s', async (_name, char, bytes) => {
    const body = JSON.stringify({ transcript: char.repeat(100_000) });
    expect(Buffer.byteLength(body)).toBe(bytes);

    const response = await send(body, { 'content-length': String(bytes) });
    expect(response.status).toBe(200);
  });
});

describe('дневной лимит', () => {
  it.each(['guest_limit', 'user_limit', 'service_limit'] as const)('%s: модель не вызываем', async (denied) => {
    take.mockResolvedValue({ denied, giveBack });
    await expectError(await sendTranscript('Привет'), 429, denied);
    expect(summarize).not.toHaveBeenCalled();
  });

  it('неверный ввод попытку не тратит', async () => {
    await sendTranscript('');
    expect(take).not.toHaveBeenCalled();
  });

  it('при успехе попытка потрачена', async () => {
    await sendTranscript('Привет');
    expect(giveBack).not.toHaveBeenCalled();
  });

  it.each([
    ['сеть оборвалась', new LlmError('llm_failed', 'connection')],
    ['модель перегружена', new LlmError('llm_failed', 'api_529')],
    ['лимит запросов модели', new LlmError('rate_limited', 'api_429')],
    ['нет ключа', new MissingApiKeyError()],
  ])('модель не работала, попытка возвращается: %s', async (_name, error) => {
    summarize.mockRejectedValue(error);
    await sendTranscript('Привет');
    expect(giveBack).toHaveBeenCalledTimes(1);
  });

  // Иначе один гость срывал бы ответы нарочно и за наш счет исчерпал бы общий лимит.
  it.each([
    ['ответ оборван', new LlmError('llm_failed', 'stop_max_tokens')],
    ['отказ модели', new LlmError('llm_failed', 'stop_refusal')],
    ['ответ не по схеме', new LlmError('llm_failed', 'invalid_output')],
    ['таймаут', new LlmError('llm_timeout')],
    ['неизвестная ошибка', new TypeError('terminated')],
  ])('модель уже работала, попытка потрачена: %s', async (_name, error) => {
    summarize.mockRejectedValue(error);
    await sendTranscript('Привет');
    expect(giveBack).not.toHaveBeenCalled();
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

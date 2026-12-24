import { describe, expect, it } from 'vitest';
import {
  MAX_TRANSCRIPT_LENGTH,
  apiErrorSchema,
  meetingSummarySchema,
  summarizeRequestSchema,
} from '@/lib/schema';

const task = { title: 'Подготовить макет', assignee: 'Аня', deadline: 'до среды', assignedBy: 'Борис', approach: 'Взять старый макет', dueDate: '2026-12-30', quote: 'Аня, подготовь макет до среды' };
const speaker = { name: 'Спикер 2', gender: null };

it('лимит текста 100 000 символов', () => {
  expect(MAX_TRANSCRIPT_LENGTH).toBe(100_000);
});

describe('summarizeRequestSchema', () => {
  it('принимает текст встречи', () => {
    expect(summarizeRequestSchema.safeParse({ transcript: 'Привет' }).success).toBe(true);
  });

  it.each(['2026-12-24', '2028-02-29'])('принимает дату встречи %s', (meetingDate) => {
    expect(summarizeRequestSchema.parse({ transcript: 'Привет', meetingDate }).meetingDate).toBe(meetingDate);
  });

  it.each(['2026-02-30', '2027-02-29', '2026-13-01', '24.12.2026', '2026-12-24T10:00:00Z', '2026-1-5', '0026-12-24', '9999-12-31', '', null, 20261224])(
    'отклоняет дату встречи %j',
    (meetingDate) => {
      expect(summarizeRequestSchema.safeParse({ transcript: 'Привет', meetingDate }).success).toBe(false);
    },
  );

  it.each([{}, { transcript: 42 }, { transcript: null }, null, 'текст'])(
    'отклоняет неверную форму: %j',
    (body) => {
      expect(summarizeRequestSchema.safeParse(body).success).toBe(false);
    },
  );
});

describe('meetingSummarySchema', () => {
  it.each([
    ['ответственный и срок названы', [task]],
    ['ответственный и срок не названы', [{ ...task, assignee: null, deadline: null }]],
    ['кто поручил и как сделает, не сказано', [{ ...task, assignedBy: null, approach: null }]],
    ['дату не посчитать, цитата не нашлась', [{ ...task, dueDate: null, quote: null }]],
    ['задач нет', []],
  ])('принимает ответ: %s', (_name, tasks) => {
    const answer = { title: 'Обсуждение планов', summary: 'Обсудили релиз.', speakers: [speaker], tasks };
    expect(meetingSummarySchema.parse(answer)).toEqual(answer);
  });

  it.each(['male', 'female', null])('принимает пол говорящего: %s', (gender) => {
    const answer = { title: 'Обсуждение планов', summary: 'Обсудили.', speakers: [{ name: 'Аня', gender }], tasks: [] };
    expect(meetingSummarySchema.parse(answer)).toEqual(answer);
  });

  const valid = { title: 'Обсуждение планов', summary: 'Обсудили.', speakers: [speaker], tasks: [task] };
  const without = (key: keyof typeof task) => ({ ...valid, tasks: [{ ...task, [key]: undefined }] });

  it.each([
    ['нет названия встречи', { ...valid, title: undefined }],
    ['пустое название встречи', { ...valid, title: ' ' }],
    ['нет резюме', { ...valid, summary: undefined }],
    ['нет списка задач', { ...valid, tasks: undefined }],
    ['задачи не списком', { ...valid, tasks: 'макет' }],
    ['задача без названия', without('title')],
    ['срок числом', { ...valid, tasks: [{ ...task, deadline: 5 }] }],
    ['поле assignee пропущено', without('assignee')],
    ['поле deadline пропущено', without('deadline')],
    ['поле assignedBy пропущено', without('assignedBy')],
    ['поле approach пропущено', without('approach')],
    ['поле dueDate пропущено', without('dueDate')],
    ['поле quote пропущено', without('quote')],
    ['dueDate не дата', { ...valid, tasks: [{ ...task, dueDate: 'до среды' }] }],
    ['approach длиннее 500 символов', { ...valid, tasks: [{ ...task, approach: 'а'.repeat(501) }] }],
    ['нет списка говорящих', { ...valid, speakers: undefined }],
    ['говорящий без имени', { ...valid, speakers: [{ name: ' ', gender: null }] }],
    ['имя говорящего длиннее 100 символов', { ...valid, speakers: [{ name: 'а'.repeat(101), gender: null }] }],
    ['неизвестный пол', { ...valid, speakers: [{ name: 'Аня', gender: 'женский' }] }],
    ['больше 100 говорящих', { ...valid, speakers: Array(101).fill(speaker) }],
  ])('отклоняет ответ модели: %s', (_name, answer) => {
    expect(meetingSummarySchema.safeParse(answer).success).toBe(false);
  });
});

describe('apiErrorSchema', () => {
  it.each([
    'invalid_request',
    'empty_transcript',
    'transcript_too_long',
    'rate_limited',
    'llm_failed',
    'llm_timeout',
    'internal',
  ])('принимает код %s', (code) => {
    expect(apiErrorSchema.safeParse({ error: { code, message: 'Текст' } }).success).toBe(true);
  });

  it('отклоняет ответ не по контракту', () => {
    expect(apiErrorSchema.safeParse({ message: 'Bad gateway' }).success).toBe(false);
  });
});

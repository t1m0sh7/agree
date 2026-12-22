import { describe, expect, it } from 'vitest';
import {
  MAX_TRANSCRIPT_LENGTH,
  apiErrorSchema,
  meetingSummarySchema,
  summarizeRequestSchema,
} from '@/lib/schema';

const task = { title: 'Подготовить макет', assignee: 'Аня', deadline: 'до среды' };

it('лимит текста 30 000 символов', () => {
  expect(MAX_TRANSCRIPT_LENGTH).toBe(30_000);
});

describe('summarizeRequestSchema', () => {
  it('принимает текст встречи', () => {
    expect(summarizeRequestSchema.safeParse({ transcript: 'Привет' }).success).toBe(true);
  });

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
    ['задач нет', []],
  ])('принимает ответ: %s', (_name, tasks) => {
    const answer = { summary: 'Обсудили релиз.', tasks };
    expect(meetingSummarySchema.parse(answer)).toEqual(answer);
  });

  it.each([
    ['нет резюме', { tasks: [] }],
    ['нет списка задач', { summary: 'Обсудили релиз.' }],
    ['задачи не списком', { summary: 'Обсудили релиз.', tasks: 'макет' }],
    ['задача без названия', { summary: 'Обсудили.', tasks: [{ assignee: null, deadline: null }] }],
    ['срок числом', { summary: 'Обсудили.', tasks: [{ ...task, deadline: 5 }] }],
    ['поле assignee пропущено', { summary: 'Обсудили.', tasks: [{ title: 'Макет', deadline: null }] }],
    ['поле deadline пропущено', { summary: 'Обсудили.', tasks: [{ title: 'Макет', assignee: null }] }],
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

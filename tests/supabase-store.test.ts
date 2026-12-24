import { createClient } from '@supabase/supabase-js';
import { expect, it, vi } from 'vitest';
import { createSupabaseStore } from '@/lib/supabase/store';

// Подменяем только сеть: клиент Supabase настоящий.
const fetchMock = vi.fn<typeof fetch>();
const store = createSupabaseStore(
  createClient('https://demo.supabase.co', 'key', { auth: { persistSession: false }, global: { fetch: fetchMock } }),
);

const task = {
  id: 't1', title: 'Макет', assignee: null, deadline: null, due_date: null, assigned_by: null,
  approach: null, quote: null, done: false, deleted_at: null as string | null,
};
const meeting = {
  id: 'm1', created_by: null, team_id: null, title: 'Релиз', meeting_date: '2026-12-24',
  created_at: '2026-12-24T10:00:00+00:00', transcript: 'Текст', summary: 'Итог',
  speakers: [{ name: 'Аня', gender: null }] as unknown[], tasks: [task],
};
const listed = async (...rows: unknown[]) => {
  fetchMock.mockResolvedValue(Response.json(rows));
  return store.list();
};

it.each([
  ['created_at', { created_at: 'infinity' }],
  ['meeting_date', { meeting_date: 'infinity' }],
])('испорченная встреча (%s) не мешает увидеть остальные', async (_name, broken) => {
  const meetings = await listed({ ...meeting, id: 'm2', ...broken }, meeting);
  expect(meetings.map(({ id }) => id)).toEqual(['m1']);
});

// Встречу целиком не прячем: иначе участник скрыл бы от команды чужую встречу.
it('испорченные задача и говорящий пропускаются, встреча остается', async () => {
  const [shown] = await listed({
    ...meeting,
    speakers: [null, { name: {} }, { gender: null }, meeting.speakers[0]],
    tasks: [{ ...task, id: 't2', deleted_at: 'infinity' }, { ...task, id: 't3', due_date: '-infinity' }, task],
  });
  expect(shown.speakers).toEqual([{ name: 'Аня', gender: null }]);
  expect(shown.tasks.map(({ id }) => id)).toEqual(['t1']);
});

it('перед записью убирает символы, которые база не принимает', async () => {
  const [shown] = await listed(meeting);
  fetchMock.mockClear().mockResolvedValue(new Response(null, { status: 204 }));
  await store.save({ ...shown, transcript: 'Те\u0000кст \ud83d', tasks: [{ ...shown.tasks[0], title: 'Ма\u0000кет' }] });
  const { p_meeting, p_tasks } = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
  expect(p_meeting.transcript).toBe('Текст \ufffd');
  expect(p_tasks[0].title).toBe('Макет');
});

it('переименование отправляет только название, без доступа бросает ошибку', async () => {
  fetchMock.mockClear().mockResolvedValue(Response.json([{ id: 'm1' }]));
  await store.renameMeeting('m1', 'Новое имя');
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ title: 'Новое имя' });
  expect(String(fetchMock.mock.calls[0][0])).toContain('id=eq.m1');

  fetchMock.mockResolvedValue(Response.json([]));
  await expect(store.renameMeeting('чужая', 'x')).rejects.toThrow('not_allowed');
});

it('правка задачи отправляет только измененные поля и возвращает задачу из базы', async () => {
  // Пока B менял ответственного, коллега A записал, как сделать.
  fetchMock.mockClear().mockResolvedValue(Response.json([{ ...task, assignee: 'Борис', approach: 'Правка A' }]));
  const updated = await store.updateTask('m1', 't1', { assignee: 'Борис' });
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ assignee: 'Борис' });
  expect(updated).toMatchObject({ id: 't1', assignee: 'Борис', approach: 'Правка A' });
});

it.each([
  [{ done: true }, { done: true }],
  [{ title: 'Новое' }, { title: 'Новое' }],
  [{ deletedAt: null }, { deleted_at: null }],
  [{ deadline: null, dueDate: null }, { deadline: null, due_date: null }],
])('правка %j не трогает другие поля', async (changes, body) => {
  fetchMock.mockClear().mockResolvedValue(Response.json([task]));
  await store.updateTask('m1', 't1', changes);
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual(body);
});

it('задачи больше нет: ошибка, а не тихий успех', async () => {
  fetchMock.mockResolvedValue(Response.json([]));
  await expect(store.updateTask('m1', 't1', { done: true })).rejects.toThrow('task_gone');
});

it('навсегда удаляет только то, что лежит в корзине', async () => {
  fetchMock.mockClear().mockResolvedValue(new Response(null, { status: 204 }));
  await store.deleteTasks(['t1']);
  expect(String(fetchMock.mock.calls[0][0])).toContain('deleted_at=not.is.null');
});

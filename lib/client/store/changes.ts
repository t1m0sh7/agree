// Каждое изменение списка встреч это чистая функция. Ими пользуются и localStorage,
// и экран: он показывает изменение сразу, не дожидаясь хранилища.
import type { Meeting, StoredTask, TaskChanges } from "./types";

export type Change = (meetings: Meeting[]) => Meeting[];

export const newestFirst: Change = (meetings) =>
  meetings.toSorted((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

/** Новая встреча встает на свое место по дате: разобрать могли и давнюю. */
export const saving =
  (meeting: Meeting): Change =>
  (meetings) =>
    newestFirst([meeting, ...meetings.filter(({ id }) => id !== meeting.id)]);

export const renaming = (id: string, title: string): Change =>
  inMeeting(id, (meeting) => ({ ...meeting, title }));

export const updatingTask = (meetingId: string, taskId: string, changes: TaskChanges): Change =>
  inMeeting(meetingId, (meeting) => ({
    ...meeting,
    tasks: meeting.tasks.map((item) => (item.id === taskId ? { ...item, ...changes } : item)),
  }));

export const addingTask = (meetingId: string, task: StoredTask): Change =>
  inMeeting(meetingId, (meeting) => ({ ...meeting, tasks: [...meeting.tasks, task] }));

export const deletingTasks =
  (ids: string[]): Change =>
  (meetings) =>
    meetings.map((meeting) => ({
      ...meeting,
      tasks: meeting.tasks.filter((task) => !ids.includes(task.id)),
    }));

export const removingMeeting =
  (id: string): Change =>
  (meetings) =>
    meetings.filter((meeting) => meeting.id !== id);

export const sharing = (id: string, teamId: string | null): Change =>
  inMeeting(id, (meeting) => ({ ...meeting, teamId }));

function inMeeting(id: string, change: (meeting: Meeting) => Meeting): Change {
  return (meetings) => meetings.map((meeting) => (meeting.id === id ? change(meeting) : meeting));
}

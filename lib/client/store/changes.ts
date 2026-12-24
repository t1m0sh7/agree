// Каждое изменение списка встреч это чистая функция. Ими пользуются и localStorage,
// и экран: он показывает изменение сразу, не дожидаясь хранилища.
import type { Meeting, StoredTask } from "./types";

export type Change = (meetings: Meeting[]) => Meeting[];

export const saving =
  (meeting: Meeting): Change =>
  (meetings) =>
    meetings.some(({ id }) => id === meeting.id)
      ? meetings.map((item) => (item.id === meeting.id ? meeting : item))
      : [meeting, ...meetings];

export const updatingTask = (meetingId: string, task: StoredTask): Change =>
  inMeeting(meetingId, (meeting) => ({
    ...meeting,
    tasks: meeting.tasks.map((item) => (item.id === task.id ? task : item)),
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

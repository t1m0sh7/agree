// Встречи гостя в localStorage. Браузер может запретить запись или переполниться:
// тогда данные живут в памяти до закрытия вкладки, а пользователь видит предупреждение.
import { z } from "zod";
import { speakerSchema, taskSchema } from "@/lib/schema";
import {
  addingTask,
  deletingTasks,
  removingMeeting,
  renaming,
  saving,
  sharing,
  updatingTask,
  type Change,
} from "./changes";
import type { Meeting, MeetingStore } from "./types";

export const LOCAL_KEY = "dogovorilis:meetings:v1";

export const meetingSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  date: z.iso.date(),
  createdAt: z.iso.datetime(),
  transcript: z.string(),
  summary: z.string(),
  speakers: z.array(speakerSchema),
  tasks: z.array(
    taskSchema.extend({ id: z.string().min(1), done: z.boolean(), deletedAt: z.string().nullable() }),
  ),
  teamId: z.string().nullable(),
});

/** Изменение принято, но браузер его не запомнит. */
export class NotPersistedError extends Error {}

export function createLocalStore(): MeetingStore {
  let memory: Meeting[] | null = null; // заполнена, только пока запись не удается

  const read = () => memory ?? readStorage();

  async function change(apply: Change) {
    const meetings = apply(read());
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(meetings));
      memory = null;
    } catch {
      memory = meetings;
      throw new NotPersistedError();
    }
  }

  return {
    list: async () => read(),
    save: (meeting) => change(saving(meeting)),
    renameMeeting: (id, title) => change(renaming(id, title)),
    async updateTask(meetingId, taskId, changes) {
      await change(updatingTask(meetingId, taskId, changes));
      const task = read().flatMap(({ tasks }) => tasks).find(({ id }) => id === taskId);
      if (!task) throw new Error("task_gone"); // удалили в соседней вкладке
      return task;
    },
    addTask: (meetingId, task) => change(addingTask(meetingId, task)),
    deleteTasks: (ids) => change(deletingTasks(ids)),
    removeMeeting: (id) => change(removingMeeting(id)),
    shareWithTeam: (id, teamId) => change(sharing(id, teamId)),
  };
}

/** Испорченные записи пропускаем, остальные показываем. */
function readStorage(): Meeting[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? "[]");
    if (!Array.isArray(saved)) return [];
    return saved.flatMap((item) => {
      const meeting = meetingSchema.safeParse(item);
      return meeting.success ? [meeting.data] : [];
    });
  } catch {
    return [];
  }
}

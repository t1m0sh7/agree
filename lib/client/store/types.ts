import type { Speaker, Task } from "@/lib/schema";

/** deletedAt: когда задачу убрали в корзину. null: задача в работе. */
export type StoredTask = Task & { id: string; done: boolean; deletedAt: string | null };

export type Meeting = {
  id: string;
  title: string;
  date: string; // день встречи, YYYY-MM-DD
  createdAt: string; // когда обработали, ISO
  transcript: string;
  summary: string;
  speakers: Speaker[];
  tasks: StoredTask[];
  teamId: string | null; // null: встречу видит только автор
  isMine?: boolean; // false: встречу открыл команде коллега
};

/** Где лежат встречи: у гостя в браузере (local.ts), у вошедшего в базе (lib/supabase/store.ts). */
export interface MeetingStore {
  list(): Promise<Meeting[]>;
  save(meeting: Meeting): Promise<void>;
  renameMeeting(id: string, title: string): Promise<void>;
  updateTask(meetingId: string, task: StoredTask): Promise<void>;
  addTask(meetingId: string, task: StoredTask): Promise<void>;
  deleteTasks(ids: string[]): Promise<void>; // навсегда; корзина это updateTask с deletedAt
  removeMeeting(id: string): Promise<void>;
  shareWithTeam(id: string, teamId: string | null): Promise<void>;
}

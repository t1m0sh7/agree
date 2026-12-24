// Встречи вошедшего человека в базе. Кому что можно, решает supabase/schema.sql, а не этот файл.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Meeting, MeetingStore, StoredTask } from "@/lib/client/store/types";
import { z } from "zod";
import { speakerSchema } from "@/lib/schema";

type TaskRecord = {
  id: string;
  title: string;
  assignee: string | null;
  deadline: string | null;
  due_date: string | null;
  assigned_by: string | null;
  approach: string | null;
  quote: string | null;
  done: boolean;
  deleted_at: string | null;
};

type MeetingRow = {
  id: string;
  created_by: string | null;
  team_id: string | null;
  title: string;
  meeting_date: string;
  created_at: string;
  transcript: string;
  summary: string;
  speakers: unknown[];
  tasks: TaskRecord[];
};

const TASK_COLUMNS =
  "id, title, assignee, deadline, due_date, assigned_by, approach, quote, done, deleted_at";
const MEETING_COLUMNS = `id, created_by, team_id, title, meeting_date, created_at, transcript, summary, speakers, tasks(${TASK_COLUMNS})`;

export function createSupabaseStore(client: SupabaseClient): MeetingStore {
  return {
    async list() {
      const { data: auth } = await client.auth.getSession();
      const { data, error } = await client
        .from("meetings")
        .select(MEETING_COLUMNS)
        .order("position", { referencedTable: "tasks" })
        .order("created_at", { referencedTable: "tasks" })
        .overrideTypes<MeetingRow[], { merge: false }>();
      if (error) throw error;
      return readRows(data, (row) => toMeeting(row, auth.session?.user.id));
    },

    async save(meeting) {
      const { error } = await client.rpc("save_meeting", clean({
        p_meeting: {
          id: meeting.id,
          title: meeting.title,
          meeting_date: meeting.date,
          created_at: meeting.createdAt,
          transcript: meeting.transcript,
          summary: meeting.summary,
          speakers: meeting.speakers,
        },
        p_tasks: meeting.tasks.map((task, position) => ({ ...toRow(task), position })),
      }));
      if (error) throw error;
    },

    /** Только название: полная запись затерла бы то, что тем временем изменили коллеги. */
    async renameMeeting(id, title) {
      const { data, error } = await client
        .from("meetings")
        .update(clean({ title }))
        .eq("id", id)
        .select("id");
      mustChange(data, error);
    },

    /** Пишет только измененные поля и возвращает задачу из базы: в ней могут быть свежие правки коллег. */
    async updateTask(meetingId, taskId, changes) {
      const { data, error } = await client
        .from("tasks")
        .update(clean(toRow(changes)))
        .eq("id", taskId)
        .eq("meeting_id", meetingId)
        .select(TASK_COLUMNS)
        .overrideTypes<TaskRecord[], { merge: false }>();
      if (error) throw error;
      if (!data.length) throw new Error("task_gone"); // удалили навсегда или закрыли доступ
      return toTask(data[0]);
    },

    async addTask(meetingId, task) {
      const { error } = await client
        .from("tasks")
        .insert(clean({ ...toRow(task), meeting_id: meetingId }));
      if (error) throw error;
    },

    /** Только из корзины: если коллега успел вернуть задачу, она останется. */
    async deleteTasks(ids) {
      const { error } = await client.from("tasks").delete().in("id", ids).not("deleted_at", "is", null);
      if (error) throw error;
    },

    async removeMeeting(id) {
      const { data, error } = await client.from("meetings").delete().eq("id", id).select("id");
      mustChange(data, error);
    },

    async shareWithTeam(id, teamId) {
      const { error } = await client.rpc("share_meeting", { p_meeting: id, p_team: teamId });
      if (error) throw error;
    },
  };
}

/** Без доступа база не сообщает об ошибке, а просто не меняет ни одной строки. */
function mustChange(rows: unknown[] | null, error: Error | null) {
  if (error) throw error;
  if (!rows?.length) throw new Error("not_allowed");
}

/**
 * Коллега может записать в общую встречу что угодно в обход интерфейса.
 * Испорченную строку пропускаем, чтобы она не прятала остальные.
 */
function readRows<Row, Item>(rows: Row[], read: (row: Row) => Item): Item[] {
  return rows.flatMap((row) => {
    try {
      return [read(row)];
    } catch {
      return [];
    }
  });
}

/** Символ NUL и половинки эмодзи Postgres не хранит и отклонил бы из-за них всю запись. */
function clean<T>(value: T): T {
  return JSON.parse(JSON.stringify(value), (_key, item) =>
    typeof item === "string" ? item.replaceAll("\0", "").toWellFormed() : item,
  );
}

/** Полей, которых нет в task, в запросе тоже не будет: clean их выбросит, и база их не тронет. */
const toRow = (task: Partial<StoredTask>): Partial<TaskRecord> => ({
  id: task.id,
  title: task.title,
  assignee: task.assignee,
  deadline: task.deadline,
  due_date: task.dueDate,
  assigned_by: task.assignedBy,
  approach: task.approach,
  quote: task.quote,
  done: task.done,
  deleted_at: task.deletedAt,
});

const toTask = (row: TaskRecord): StoredTask => ({
  id: row.id,
  title: row.title,
  assignee: row.assignee,
  deadline: row.deadline,
  dueDate: row.due_date && toDay(row.due_date),
  assignedBy: row.assigned_by,
  approach: row.approach,
  quote: row.quote,
  done: row.done,
  deletedAt: row.deleted_at && toIso(row.deleted_at),
});

const toMeeting = (row: MeetingRow, userId?: string): Meeting => ({
  id: row.id,
  title: row.title,
  date: toDay(row.meeting_date),
  createdAt: toIso(row.created_at),
  transcript: row.transcript,
  summary: row.summary,
  speakers: readRows(row.speakers, (speaker) => speakerSchema.parse(speaker)),
  tasks: readRows(row.tasks, toTask),
  teamId: row.team_id,
  isMine: row.created_by === userId,
  authorId: row.created_by,
});

const toDay = (day: string) => z.iso.date().parse(day);

/** База пишет время как 10:00:00+00:00, а гостевое хранилище как 10:00:00.000Z. */
const toIso = (time: string) => new Date(time).toISOString();

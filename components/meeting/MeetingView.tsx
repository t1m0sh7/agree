"use client";

import { useRef, useState } from "react";
import { TaskCard } from "@/components/tasks/TaskCard";
import { TaskDetails } from "@/components/tasks/TaskDetails";
import { TaskForm } from "@/components/tasks/TaskForm";
import { Icon } from "@/components/ui/Icon";
import { formatMeeting, NO_TASKS_MESSAGE } from "@/lib/client/format-meeting";
import { useListMotion } from "@/lib/client/motion/use-list-motion";
import { createTask, isAgreed, liveTasks } from "@/lib/client/store/meeting";
import { addTask, updateTask, useMeetings } from "@/lib/client/store/meetings";
import type { Meeting, StoredTask } from "@/lib/client/store/types";
import { moveToTrash } from "@/lib/client/tasks";
import { CopyButton } from "./CopyButton";
import "./meeting.css";

const NEW_TASK = "new";

/** isLocked: встреча не сохранена, поэтому правки пока некуда записывать. */
type Props = { meeting: Meeting; isLocked?: boolean };

/** Итог встречи: резюме, задачи и «Не договорились». Стоит и на главной, и на странице встречи. */
export function MeetingView({ meeting: given, isLocked = false }: Props) {
  const { meetings } = useMeetings();
  // В списке встреча свежее. Нет ее там, если запись не удалась: тогда показываем то, что дали.
  const meeting = meetings.find(({ id }) => id === given.id) ?? given;
  const [openId, setOpenId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  useListMotion(list);

  const tasks = liveTasks(meeting);
  const unclear = tasks.filter((task) => !task.done && !isAgreed(task));
  const done = tasks.filter((task) => task.done).length;
  const people = peopleOf(meeting);
  // Открыта одна форма, пока ее не закрыли: иначе недописанный текст пропал бы.
  const isBusy = editingId === NEW_TASK || tasks.some((task) => task.id === editingId);
  const canEdit = !isLocked && !isBusy;

  function edit(id: string) {
    setOpenId(null);
    setEditingId(id);
  }

  function close(id: string) {
    setEditingId(null);
    // Форма исчезла вместе с фокусом: возвращаем его на карточку.
    requestAnimationFrame(() => {
      const card = id === NEW_TASK ? "#add-task" : `[data-key="${id}"] .tick`;
      document.querySelector<HTMLElement>(card)?.focus({ preventScroll: true });
    });
  }

  return (
    <div className="results">
      <section className="summary glass arrive">
        <h2 className="h2">Резюме встречи</h2>
        <p className="lead">{meeting.summary}</p>
      </section>

      <section>
        <div className="under">
          <h2 className="h2">Задачи</h2>
          {tasks.length > 0 ? (
            <span className="progress" role="status">
              сделано {done} из {tasks.length}
            </span>
          ) : null}
          <div className="acts">
            <CopyButton text={formatMeeting(meeting)} label="Скопировать итоги" />
          </div>
        </div>

        {tasks.length > 0 ? (
          <ul className="list" ref={list}>
            {tasks.map((task, index) => {
              const row = { task, meeting };
              return editingId === task.id ? (
                <li key={task.id} className="task-edit glass" data-key={task.id}>
                  <TaskForm
                    task={task}
                    people={people}
                    onCancel={() => close(task.id)}
                    onSave={async (changed) => {
                      const isSaved = await updateTask(meeting.id, { ...task, ...changed });
                      if (isSaved) close(task.id);
                      return isSaved;
                    }}
                    onRemove={() => {
                      moveToTrash([row]);
                      close(NEW_TASK);
                    }}
                  />
                </li>
              ) : (
                <TaskCard
                  key={task.id}
                  row={row}
                  index={index}
                  onEdit={() => edit(task.id)}
                  canEdit={canEdit}
                  isLocked={isLocked}
                  details={
                    task.quote || task.deadline
                      ? {
                          label: "Из разговора",
                          open: openId === task.id,
                          onToggle: () => setOpenId(openId === task.id ? null : task.id),
                          content: <TaskDetails row={row} />,
                        }
                      : undefined
                  }
                />
              );
            })}
          </ul>
        ) : (
          <p className="empty glass">{NO_TASKS_MESSAGE}</p>
        )}

        {editingId === NEW_TASK ? (
          <div className="task-edit glass">
            <TaskForm
              people={people}
              onCancel={() => close(NEW_TASK)}
              onSave={async (task) => {
                const isSaved = await addTask(meeting.id, createTask(task));
                if (isSaved) close(NEW_TASK);
                return isSaved;
              }}
            />
          </div>
        ) : (
          <button type="button" id="add-task" className="btn quiet" disabled={!canEdit} onClick={() => edit(NEW_TASK)}>
            <Icon name="plus" />
            <span className="tx">Добавить задачу</span>
          </button>
        )}
      </section>

      {unclear.length > 0 ? <Unclear tasks={unclear} canEdit={canEdit} onEdit={edit} /> : null}
    </div>
  );
}

/** Чего не хватает задачам. Сами задачи остаются в списке выше, здесь только напоминание. */
type UnclearProps = { tasks: StoredTask[]; canEdit: boolean; onEdit: (id: string) => void };

function Unclear({ tasks, canEdit, onEdit }: UnclearProps) {
  return (
    <section className="unclear glass arrive">
      <h2 className="h2">Не договорились</h2>
      <div>
        {tasks.map((task) => (
          <button key={task.id} type="button" disabled={!canEdit} onClick={() => onEdit(task.id)}>
            <span>{task.title}</span>
            <small>{missing(task)}</small>
            <span className="fix">Уточнить</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function missing(task: StoredTask): string {
  const hasDue = Boolean(task.dueDate || task.deadline);
  if (!task.assignee && !hasDue) return "нет ответственного и срока";
  return task.assignee ? "нет срока" : "нет ответственного";
}

const peopleOf = ({ speakers, tasks }: Meeting) => [
  ...new Set([...speakers.map(({ name }) => name), ...tasks.flatMap(({ assignee }) => assignee || [])]),
];

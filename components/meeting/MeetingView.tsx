"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { TaskCard } from "@/components/tasks/TaskCard";
import { TaskDetails } from "@/components/tasks/TaskDetails";
import { TaskForm } from "@/components/tasks/TaskForm";
import { Fold } from "@/components/ui/Fold";
import { Icon } from "@/components/ui/Icon";
import { formatMeeting, NO_TASKS_MESSAGE } from "@/lib/client/format-meeting";
import { bringIntoView } from "@/lib/client/motion/bring-into-view";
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

/** Итог встречи: резюме, задачи и «Осталось уточнить». Стоит и на главной, и на странице встречи. */
export function MeetingView({ meeting: given, isLocked = false }: Props) {
  const { meetings } = useMeetings();
  // В списке встреча свежее. Нет ее там, если запись не удалась: тогда показываем то, что дали.
  const meeting = meetings.find(({ id }) => id === given.id) ?? given;
  const [openId, setOpenId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const pressed = useRef(""); // id кнопки, которой открыли форму
  const list = useRef<HTMLUListElement>(null);
  useListMotion(list, true);

  const tasks = liveTasks(meeting);
  const done = tasks.filter((task) => task.done).length;
  const people = peopleOf(meeting);
  // Открыта одна форма, пока ее не закрыли: иначе недописанный текст пропал бы.
  const isBusy = editingId === NEW_TASK || tasks.some((task) => task.id === editingId);
  const canEdit = !isLocked && !isBusy;

  function edit(id: string, button: string) {
    pressed.current = button;
    setOpenId(null);
    setEditingId(id);
  }

  function close(id: string) {
    flushSync(() => setEditingId(null));
    // Фокус был в форме: возвращаем его на нажатую кнопку, а если она пропала, на саму карточку.
    const places = [pressed.current, `edit-${id}`, "add-task"].map((place) => document.getElementById(place));
    const target = places.find((place) => place && !place.closest("[inert]"));
    if (!target) return;
    target.focus({ preventScroll: true });
    bringIntoView(target);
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
            <CopyButton text={formatMeeting(meeting)} label="Скопировать резюме" />
          </div>
        </div>

        <ul className="list" ref={list}>
          {tasks.map((task, index) => {
            const row = { task, meeting };
            return (
              <TaskCard
                key={task.id}
                row={row}
                index={index}
                onEdit={() => edit(task.id, `edit-${task.id}`)}
                canEdit={canEdit}
                isLocked={isLocked}
                editor={{
                  open: editingId === task.id,
                  form: (
                    <TaskForm
                      task={task}
                      people={people}
                      onCancel={() => close(task.id)}
                      onSave={async (_, changes) => {
                        const isSaved = await updateTask(meeting.id, task.id, changes);
                        if (isSaved) close(task.id);
                        return isSaved;
                      }}
                      onRemove={() => {
                        moveToTrash([row]);
                        close(NEW_TASK);
                      }}
                    />
                  ),
                }}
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
        <Fold open={tasks.length === 0}>
          <p className="empty glass">{NO_TASKS_MESSAGE}</p>
        </Fold>

        <Fold open={editingId === NEW_TASK}>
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
        </Fold>
        <Fold open={editingId !== NEW_TASK}>
          <button type="button" id="add-task" className="btn quiet" disabled={!canEdit} onClick={() => edit(NEW_TASK, "add-task")}>
            <Icon name="plus" />
            <span className="tx">Добавить задачу</span>
          </button>
        </Fold>
      </section>

      <Unclear tasks={meeting.tasks} canEdit={canEdit} onEdit={(id) => edit(id, `fix-${id}`)} />
    </div>
  );
}

/** Чего не хватает задачам. Сами задачи остаются в списке выше, здесь только напоминание. */
type UnclearProps = { tasks: StoredTask[]; canEdit: boolean; onEdit: (id: string) => void };

function Unclear({ tasks, canEdit, onEdit }: UnclearProps) {
  // Строка есть у каждой задачи, но раскрыта только у неясной: договорились, и она сворачивается.
  return (
    <Fold open={tasks.some(isUnclear)}>
      <section className="unclear glass arrive">
        <h2 className="h2">Осталось уточнить</h2>
        <div>
          {tasks.map((task) => (
            <Fold key={task.id} open={isUnclear(task)}>
              <button type="button" id={`fix-${task.id}`} disabled={!canEdit} onClick={() => onEdit(task.id)}>
                <span>{task.title}</span>
                <small>{missing(task)}</small>
                <span className="fix">Уточнить</span>
              </button>
            </Fold>
          ))}
        </div>
      </section>
    </Fold>
  );
}

const isUnclear = (task: StoredTask) => !task.deletedAt && !task.done && !isAgreed(task);

function missing(task: StoredTask): string {
  const hasDue = Boolean(task.dueDate || task.deadline);
  if (!task.assignee && !hasDue) return "нет ответственного и срока";
  return task.assignee ? "нет срока" : "нет ответственного";
}

const peopleOf = ({ speakers, tasks }: Meeting) => [
  ...new Set([...speakers.map(({ name }) => name), ...tasks.flatMap(({ assignee }) => assignee || [])]),
];

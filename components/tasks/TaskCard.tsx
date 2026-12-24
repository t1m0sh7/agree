"use client";

import type { CSSProperties, ReactNode } from "react";
import { Fold } from "@/components/ui/Fold";
import { Icon } from "@/components/ui/Icon";
import { Sign } from "@/components/ui/Sign";
import { formatDue, isOverdue } from "@/lib/client/dates";
import { updateTask } from "@/lib/client/store/meetings";
import type { Meeting } from "@/lib/client/store/types";
import type { TaskRow } from "@/lib/client/tasks";
import "./tasks.css";

type Props = {
  row: TaskRow;
  index: number; // место в списке: карточки приходят по очереди
  /** Кнопка под названием и то, что она раскрывает. */
  details?: { label: string; open: boolean; onToggle: () => void; content: ReactNode };
  onEdit?: () => void;
  /** Форма правки. Карточка раскрывается в нее на своем месте и сворачивается обратно. */
  editor?: { open: boolean; form: ReactNode };
  canEdit?: boolean; // false: уже открыта другая форма
  isLocked?: boolean; // встреча не сохранена, отметку записать некуда
  selection?: { active: boolean; picked: boolean; onToggle: (range: boolean) => void };
  inTrash?: boolean;
};

export function TaskCard({ row, index, details, onEdit, editor, canEdit = true, isLocked, selection, inTrash }: Props) {
  const { task, meeting } = row;
  const isSelecting = selection?.active ?? false;
  const detailsId = `details-${task.id}`;
  const classes = ["task glass arrive", task.done && "done", selection?.picked && "picked"];

  return (
    <li
      className={classes.filter(Boolean).join(" ")}
      style={{ "--i": Math.min(index, 8) } as CSSProperties}
      data-key={task.id}
      // При выделении вся карточка это одна большая метка. Содержимое inert, поэтому нажатие приходит сюда.
      onClick={isSelecting ? (event) => selection?.onToggle(event.shiftKey) : undefined}
      onMouseDown={isSelecting ? (event) => event.shiftKey && event.preventDefault() : undefined}
    >
      {selection ? (
        <button
          type="button"
          className="pick"
          role="checkbox"
          aria-checked={selection.picked}
          aria-label={`Выбрать: ${task.title}`}
        >
          <i>
            <Icon name="check" />
          </i>
        </button>
      ) : null}

      <Fold open={!editor?.open}>
        <div className="real" inert={isSelecting}>
          {inTrash ? (
            <span />
          ) : (
            <button
              type="button"
              className="tick"
              disabled={isLocked}
              role="checkbox"
              aria-checked={task.done}
              aria-label={`Сделано: ${task.title}`}
              onClick={() => updateTask(meeting.id, task.id, { done: !task.done })}
            >
              <i>
                <Icon name="check" />
              </i>
            </button>
          )}

          <div className="info">
            <div className="t">
              <span>{task.title}</span>
            </div>
            {task.approach ? <p className="how">{task.approach}</p> : null}
            {inTrash ? <span className="from">{meeting.title}</span> : null}
            {details || onEdit ? (
              <div className="task-links">
                {details ? (
                  <button
                    type="button"
                    className="from"
                    aria-expanded={details.open}
                    aria-controls={details.open ? detailsId : undefined}
                    onClick={details.onToggle}
                  >
                    {details.label}
                    <Icon name="down" />
                  </button>
                ) : null}
                {onEdit ? (
                  <button
                    type="button"
                    id={`edit-${task.id}`}
                    className="from"
                    disabled={!canEdit}
                    onClick={onEdit}
                    aria-label={`Изменить: ${task.title}`}
                  >
                    Изменить
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          <People row={row} />
          <Due row={row} />
        </div>

        {details ? (
          <Fold open={details.open} id={detailsId}>
            {details.content}
          </Fold>
        ) : null}
      </Fold>
      {editor ? <Fold open={editor.open}>{editor.form}</Fold> : null}
    </li>
  );
}

function People({ row: { task, meeting } }: { row: TaskRow }) {
  const { assignee, assignedBy } = task;
  const giver = assignedBy && assignedBy !== assignee ? assignedBy : null;
  const isVolunteer = Boolean(assignee) && assignedBy === assignee;

  return (
    <>
      <div className="pair" aria-hidden="true">
        {giver ? <Sign className="giver" size={24} name={giver} gender={genderOf(meeting, giver)} /> : null}
        {giver && assignee ? <Icon name="arrow" /> : null}
        {assignee ? <Sign name={assignee} gender={genderOf(meeting, assignee)} /> : null}
      </div>
      <div className="who">
        {assignee ? <b>{assignee}</b> : null}
        {giver ? <small>{`${byGender(meeting, giver, "поручил", "поручила", "от кого:")} ${giver}`}</small> : null}
        {assignee && isVolunteer ? (
          <small>{byGender(meeting, assignee, "взял на себя", "взяла на себя", "по своей инициативе")}</small>
        ) : null}
      </div>
    </>
  );
}

function Due({ row: { task } }: { row: TaskRow }) {
  const due = formatDue(task);
  if (!due) return null;
  const isLate = !task.done && !task.deletedAt && isOverdue(task.dueDate);
  return <span className={isLate ? "when late" : "when"}>{isLate ? `просрочено, ${due}` : due}</span>;
}

const genderOf = (meeting: Meeting, name: string) =>
  meeting.speakers.find((speaker) => speaker.name === name)?.gender ?? null;

function byGender(meeting: Meeting, name: string, male: string, female: string, unknown: string) {
  const gender = genderOf(meeting, name);
  return gender === "male" ? male : gender === "female" ? female : unknown;
}

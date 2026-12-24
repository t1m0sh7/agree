"use client";

import { useId, useState, type FormEvent, type KeyboardEvent } from "react";
import type { Task } from "@/lib/schema";
import "./tasks.css";

type Props = {
  task?: Task; // нет: добавляем новую
  people: string[]; // подсказки к ответственному
  onSave: (task: Task) => void;
  onCancel: () => void;
  onRemove?: () => void;
};

const EMPTY: Task = {
  title: "", assignee: null, deadline: null, dueDate: null, assignedBy: null, approach: null, quote: null,
};

export function TaskForm({ task = EMPTY, people, onSave, onCancel, onRemove }: Props) {
  const [isEmpty, setIsEmpty] = useState(false);
  const id = useId();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name)).trim() || null;
    const title = read("title");
    if (!title) {
      setIsEmpty(true);
      event.currentTarget.querySelector("input")?.focus();
      return;
    }
    const dueDate = read("dueDate");
    onSave({
      ...task,
      title,
      assignee: read("assignee"),
      approach: read("approach"),
      dueDate,
      // Дату стерли: срока больше нет, и слова о нем тоже убираем.
      deadline: task.dueDate && !dueDate ? null : task.deadline,
    });
  }

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key === "Escape") onCancel();
  }

  return (
    <form className="task-form" onSubmit={submit} onKeyDown={closeOnEscape} noValidate>
      <label className="wide">
        <span>Что сделать</span>
        <input
          name="title"
          defaultValue={task.title}
          autoFocus
          autoComplete="off"
          aria-invalid={isEmpty}
          aria-describedby={isEmpty ? `${id}-error` : undefined}
          onChange={() => setIsEmpty(false)}
        />
        {isEmpty ? (
          <em id={`${id}-error`} role="alert">
            Напишите, что нужно сделать
          </em>
        ) : null}
      </label>
      <label>
        <span>Кто делает</span>
        <input
          name="assignee"
          defaultValue={task.assignee ?? ""}
          list={`${id}-people`}
          maxLength={100}
          autoComplete="off"
        />
      </label>
      <datalist id={`${id}-people`}>
        {people.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <label>
        <span>До какого числа</span>
        <input name="dueDate" type="date" defaultValue={task.dueDate ?? ""} min="2000-01-01" max="2099-12-31" />
        {task.deadline ? <small>На встрече сказали: «{task.deadline}»</small> : null}
      </label>
      <label className="wide">
        <span>Как сделать</span>
        <input name="approach" defaultValue={task.approach ?? ""} maxLength={500} autoComplete="off" />
      </label>
      <div className="form-acts wide">
        {onRemove ? (
          <button type="button" className="btn quiet to-trash" onClick={onRemove}>
            <span className="tx">В корзину</span>
          </button>
        ) : null}
        <button type="button" className="btn quiet" onClick={onCancel}>
          <span className="tx">Отмена</span>
        </button>
        <button type="submit" className="btn main">
          <span className="tx">Сохранить</span>
        </button>
      </div>
    </form>
  );
}

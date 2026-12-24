"use client";

import { useId, useState, type FormEvent, type KeyboardEvent } from "react";
import { DatePicker } from "@/components/ui/DatePicker";
import { MAX_DAY, MIN_DAY } from "@/lib/client/dates";
import type { Task } from "@/lib/schema";
import "./tasks.css";

type Props = {
  task?: Task; // нет: добавляем новую
  people: string[]; // подсказки к ответственному
  onSave: (task: Task) => Promise<boolean>; // false: не записалось, форма остается с текстом
  onCancel: () => void;
  onRemove?: () => void;
};

const EMPTY: Task = {
  title: "", assignee: null, deadline: null, dueDate: null, assignedBy: null, approach: null, quote: null,
};

export function TaskForm({ task = EMPTY, people, onSave, onCancel, onRemove }: Props) {
  const [isEmpty, setIsEmpty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [said, setSaid] = useState(task.deadline); // срок словами со встречи
  const [dueDate, setDueDate] = useState(task.dueDate ?? "");
  const id = useId();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name)).trim() || null;
    const title = read("title");
    if (!title) {
      setIsEmpty(true);
      event.currentTarget.querySelector("input")?.focus();
      return;
    }
    setIsSaving(true);
    await onSave({
      ...task,
      title,
      assignee: read("assignee"),
      approach: read("approach"),
      dueDate: dueDate || null,
      // Дату стерли: срока больше нет, и слова о нем тоже убираем.
      deadline: task.dueDate && !dueDate ? null : said,
    });
    setIsSaving(false);
  }

  function closeOnEscape(event: KeyboardEvent) {
    if (event.currentTarget.querySelector(":popover-open")) return; // Esc закрывает только календарь
    if (event.key === "Escape" && !isSaving) onCancel();
  }

  return (
    <form className="task-form" onSubmit={submit} onKeyDown={closeOnEscape} noValidate>
      <label className="wide">
        <span>Что сделать</span>
        <input
          name="title"
          maxLength={1000}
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
      <div>
        <DatePicker
          id={`${id}-date`}
          label="До какого числа"
          value={dueDate}
          min={MIN_DAY}
          max={MAX_DAY}
          isOptional
          onChange={setDueDate}
        />
        {said ? (
          <small>
            На встрече сказали: «{said}»
            {/* Дату убирают в календаре, а слова без даты только так. */}
            {task.dueDate ? null : (
              <button
                type="button"
                onClick={() => {
                  setSaid(null);
                  document.getElementById(`${id}-date`)?.focus();
                }}
              >
                Убрать срок
              </button>
            )}
          </small>
        ) : null}
      </div>
      <label className="wide">
        <span>Как сделать</span>
        <input name="approach" defaultValue={task.approach ?? ""} maxLength={500} autoComplete="off" />
      </label>
      <div className="form-acts wide">
        {onRemove ? (
          <button type="button" className="btn quiet to-trash" disabled={isSaving} onClick={onRemove}>
            <span className="tx">В корзину</span>
          </button>
        ) : null}
        <button type="button" className="btn quiet" disabled={isSaving} onClick={onCancel}>
          <span className="tx">Отмена</span>
        </button>
        <button type="submit" className="btn main" disabled={isSaving}>
          <span className="tx">Сохранить</span>
        </button>
      </div>
    </form>
  );
}

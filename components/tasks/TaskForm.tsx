"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { DatePicker } from "@/components/ui/DatePicker";
import { Fold } from "@/components/ui/Fold";
import { MAX_DAY, MIN_DAY } from "@/lib/client/dates";
import { bringIntoView } from "@/lib/client/motion/bring-into-view";
import { changedFields } from "@/lib/client/store/meeting";
import type { TaskChanges } from "@/lib/client/store/types";
import type { Task } from "@/lib/schema";
import "./tasks.css";

type Props = {
  task?: Task; // нет: добавляем новую
  people: string[]; // подсказки к ответственному
  /** changes: только то, что изменили. */
  onSave: (task: Task, changes: TaskChanges) => Promise<boolean>; // false: не записалось, форма остается с текстом
  onCancel: () => void;
  onRemove?: () => void;
};

const EMPTY: Task = {
  title: "", assignee: null, deadline: null, dueDate: null, assignedBy: null, approach: null, quote: null,
};

export function TaskForm({ task: given = EMPTY, people, onSave, onCancel, onRemove }: Props) {
  const [task] = useState(given); // какой она была при открытии: с этим сравниваем правки
  const [isEmpty, setIsEmpty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [said, setSaid] = useState(task.deadline); // срок словами со встречи
  const [dueDate, setDueDate] = useState(task.dueDate ?? "");
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);

  // Форма только начала раскрываться. autoFocus прокрутил бы страницу рывком.
  useEffect(() => {
    const form = formRef.current!;
    form.querySelector("input")!.focus({ preventScroll: true });
    bringIntoView(form);
  }, []);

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
    const edited: Task = {
      ...task,
      title,
      assignee: read("assignee"),
      approach: read("approach"),
      dueDate: dueDate || null,
      // Дату стерли: срока больше нет, и слова о нем тоже убираем.
      deadline: task.dueDate && !dueDate ? null : said,
    };
    await onSave(edited, changedFields(task, edited));
    setIsSaving(false);
  }

  function closeOnEscape(event: KeyboardEvent) {
    if (event.currentTarget.querySelector(":popover-open")) return; // Esc закрывает только календарь
    if (event.key === "Escape" && !isSaving) onCancel();
  }

  return (
    <form ref={formRef} className="task-form" onSubmit={submit} onKeyDown={closeOnEscape} noValidate>
      <label className="wide">
        <span>Что сделать</span>
        <input
          name="title"
          maxLength={1000}
          defaultValue={task.title}
          autoComplete="off"
          aria-invalid={isEmpty}
          aria-describedby={isEmpty ? `${id}-error` : undefined}
          onChange={() => setIsEmpty(false)}
        />
        <Fold open={isEmpty}>
          <em id={`${id}-error`} role="alert">
            Напишите, что нужно сделать
          </em>
        </Fold>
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
        <Fold open={Boolean(said)}>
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
        </Fold>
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

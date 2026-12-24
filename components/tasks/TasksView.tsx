"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRef, useState, type CSSProperties } from "react";
import { PageHead } from "@/components/meeting/PageHead";
import { WithMeetings } from "@/components/meeting/WithMeetings";
import { Deck } from "@/components/shell/Deck";
import { Chips } from "@/components/ui/Chips";
import { Icon } from "@/components/ui/Icon";
import { useListMotion } from "@/lib/client/motion/use-list-motion";
import type { Meeting } from "@/lib/client/store/types";
import {
  countPeople,
  countRows,
  liveRows,
  matches,
  moveToTrash,
  sortRows,
  trashRows,
  type Filter,
  type Period,
} from "@/lib/client/tasks";
import { TaskCard } from "./TaskCard";
import { TaskDetails } from "./TaskDetails";
import { focusAfter, useSelection } from "./use-selection";
import "./tasks.css";

const PERIODS: { id: Period; label: string }[] = [
  { id: "overdue", label: "Просрочено" },
  { id: "week", label: "На этой неделе" },
  { id: "nobody", label: "Без ответственного" },
];

export function TasksView() {
  return <WithMeetings title="Задачи">{(meetings) => <Tasks meetings={meetings} />}</WithMeetings>;
}

function Tasks({ meetings }: { meetings: Meeting[] }) {
  const [filter, setFilter] = useUrlFilter();
  const live = liveRows(meetings);
  const done = live.filter(({ task }) => task.done);
  // Сделанные стоят внизу, но карточка не прыгает из-под руки: порядок обновится при следующем входе.
  const [doneAtStart] = useState(() => new Set(done.map(({ task }) => task.id)));
  const shown = sortRows(live, doneAtStart).filter((row) => matches(row, filter));
  const ids = shown.map(({ task }) => task.id);

  const [openId, setOpenId] = useState<string | null>(null);
  const selection = useSelection({ ids, onDelete: trashPicked });
  const list = useRef<HTMLOListElement>(null);
  useListMotion(list);

  function trashPicked() {
    moveToTrash(shown.filter(({ task }) => selection.picked.includes(task.id)));
    focusAfter(ids, selection.picked, ".tick", "#to-trash");
    selection.stop();
  }

  function toggleSelecting() {
    setOpenId(null);
    if (selection.isActive) selection.stop();
    else selection.start();
  }

  return (
    <section className="view">
      <PageHead title="Задачи" sub={live.length > 0 ? `Открыто ${live.length - done.length}, сделано ${done.length}` : null}>
        {live.length > 0 ? (
          <button type="button" className="btn quiet" aria-pressed={selection.isActive} onClick={toggleSelecting}>
            <span className="tx">{selection.isActive ? "Готово" : "Выбрать"}</span>
          </button>
        ) : null}
        <TrashLink count={trashRows(meetings).length} />
      </PageHead>

      {live.length > 0 ? <Filters rows={live} filter={filter} onChange={setFilter} /> : null}

      <ol className={selection.isActive ? "list picking" : "list"} ref={list}>
        {shown.map((row, index) => (
          <TaskCard
            key={row.task.id}
            row={row}
            index={index}
            selection={selection.forCard(row.task.id)}
            details={{
              label: row.meeting.title,
              open: openId === row.task.id,
              onToggle: () => setOpenId(openId === row.task.id ? null : row.task.id),
              content: <TaskDetails row={row} withMeeting />,
            }}
          />
        ))}
      </ol>
      {shown.length === 0 ? (
        <Empty isFiltered={live.length > 0} onReset={() => setFilter({ person: null, period: null })} />
      ) : null}

      {selection.isActive ? (
        <Deck label="Действия с выбранными">
          <button type="button" className="btn quiet round" aria-label="Выйти из выделения" onClick={selection.stop}>
            <Icon name="close" />
          </button>
          <span className="picked-n" role="status">
            <span className="long">Выбрано </span>
            <b>{selection.picked.length}</b>
          </span>
          <button type="button" className="btn quiet" onClick={selection.toggleAll}>
            <span className="tx">{selection.isAll ? "Снять" : "Все"}</span>
          </button>
          <button type="button" className="btn main" disabled={selection.picked.length === 0} onClick={trashPicked}>
            <Icon name="bin" />
            <span className="tx">В корзину</span>
          </button>
        </Deck>
      ) : null}
    </section>
  );
}

function TrashLink({ count }: { count: number }) {
  return (
    <Link id="to-trash" className="btn quiet" href="/tasks/trash">
      <Icon name="bin" />
      <span className="tx">
        Корзина{count > 0 ? <b className="trash-count">{count}</b> : null}
      </span>
    </Link>
  );
}

type FiltersProps = { rows: ReturnType<typeof liveRows>; filter: Filter; onChange: (filter: Filter) => void };

/** Числа и люди работают вместе: «Просрочено» у Ани. Только «Без ответственного» человека снимает. */
function Filters({ rows, filter, onChange }: FiltersProps) {
  const people = countPeople(rows);

  return (
    <>
      <div className="periods" role="group" aria-label="Какие задачи показать">
        {PERIODS.map(({ id, label }, index) => {
          const person = id === "nobody" ? null : filter.person;
          return (
            <button
              key={id}
              type="button"
              className="glass arrive"
              style={{ "--i": index } as CSSProperties}
              aria-pressed={filter.period === id}
              onClick={() => onChange({ person, period: filter.period === id ? null : id })}
            >
              <b>{countRows(rows, { person, period: id })}</b>
              <span>{label}</span>
            </button>
          );
        })}
      </div>
      {people.length > 0 ? (
        <Chips
          label="Чьи задачи"
          items={[
            { id: "", label: "Все" },
            ...people.map(({ name, open }) => ({ id: name, label: open > 0 ? `${name} (${open})` : name })),
          ]}
          value={filter.person ?? ""}
          onChange={(name) =>
            onChange({ person: name || null, period: name && filter.period === "nobody" ? null : filter.period })
          }
        />
      ) : null}
    </>
  );
}

function Empty({ isFiltered, onReset }: { isFiltered: boolean; onReset: () => void }) {
  return (
    <div className="empty glass arrive">
      <p>{isFiltered ? "Таких задач нет" : "Задач пока нет. Они появятся, когда вы обработаете встречу"}</p>
      {isFiltered ? (
        <button type="button" className="btn quiet" onClick={onReset}>
          <span className="tx">Показать все</span>
        </button>
      ) : (
        <Link className="btn main" href="/">
          <span className="tx">Новая встреча</span>
        </Link>
      )}
    </div>
  );
}

/** Фильтр живет в адресе: он не теряется, когда открыли встречу и вернулись назад. */
function useUrlFilter(): [Filter, (filter: Filter) => void] {
  const params = useSearchParams();
  const period = PERIODS.find(({ id }) => id === params.get("show"))?.id ?? null;

  function setFilter({ person, period }: Filter) {
    const next = new URLSearchParams();
    if (person) next.set("who", person);
    if (period) next.set("show", period);
    window.history.replaceState(null, "", next.size > 0 ? `/tasks?${next}` : "/tasks");
  }

  return [{ person: params.get("who"), period }, setFilter];
}

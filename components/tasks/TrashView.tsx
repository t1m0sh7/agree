"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { PageHead } from "@/components/meeting/PageHead";
import { WithMeetings } from "@/components/meeting/WithMeetings";
import { Deck } from "@/components/shell/Deck";
import { Icon } from "@/components/ui/Icon";
import { useListMotion } from "@/lib/client/motion/use-list-motion";
import { plural } from "@/lib/client/plural";
import type { Meeting } from "@/lib/client/store/types";
import { deleteForever, restoreFromTrash, trashRows, type TaskRow } from "@/lib/client/tasks";
import { ConfirmDialog } from "./ConfirmDialog";
import { TaskCard } from "./TaskCard";
import { focusAfter, useSelection } from "./use-selection";
import "./tasks.css";

export function TrashView() {
  return <WithMeetings title="Корзина">{(meetings) => <Trash meetings={meetings} />}</WithMeetings>;
}

function Trash({ meetings }: { meetings: Meeting[] }) {
  const rows = trashRows(meetings);
  const ids = rows.map(({ task }) => task.id);
  const [asking, setAsking] = useState<string[] | null>(null); // что собираемся удалить навсегда
  const selection = useSelection({ ids, isAlwaysOn: true, onDelete: () => setAsking(selection.picked) });
  const { picked } = selection;
  const list = useRef<HTMLOListElement>(null);
  useListMotion(list);

  function act(action: (rows: TaskRow[]) => void, target: string[]) {
    action(rows.filter(({ task }) => target.includes(task.id)));
    focusAfter(ids, target, ".pick", "#to-tasks");
    selection.clear();
  }

  return (
    <section className="view">
      <PageHead
        title="Корзина"
        sub={rows.length > 0 ? "Отсюда задачу можно вернуть на место" : "Сюда попадают удаленные задачи"}
      >
        <Link id="to-tasks" className="btn quiet" href="/tasks">
          <Icon name="back" />
          <span className="tx">К задачам</span>
        </Link>
        {rows.length > 0 ? (
          <button type="button" className="btn quiet" onClick={() => setAsking(ids)}>
            <span className="tx">Очистить корзину</span>
          </button>
        ) : null}
      </PageHead>

      <ol className="list picking" ref={list}>
        {rows.map((row, index) => (
          <TaskCard key={row.task.id} row={row} index={index} inTrash selection={selection.forCard(row.task.id)} />
        ))}
      </ol>
      {rows.length === 0 ? (
        <div className="empty glass arrive">
          <p>Корзина пуста. Удаленные задачи будут ждать здесь, пока вы не решите, что с ними делать</p>
        </div>
      ) : null}

      {picked.length > 0 ? (
        <Deck label="Действия с выбранными">
          <button type="button" className="btn quiet round" aria-label="Снять выделение" onClick={selection.clear}>
            <Icon name="close" />
          </button>
          <span className="picked-n" role="status">
            <span className="long">Выбрано </span>
            <b>{picked.length}</b>
          </span>
          <button type="button" className="btn quiet" onClick={selection.toggleAll}>
            <span className="tx">{selection.isAll ? "Снять" : "Все"}</span>
          </button>
          <button type="button" className="btn quiet" onClick={() => act(restoreFromTrash, picked)}>
            <span className="tx">Вернуть</span>
          </button>
          <button type="button" className="btn main" onClick={() => setAsking(picked)}>
            <span className="tx">
              Удалить<span className="long"> навсегда</span>
            </span>
          </button>
        </Deck>
      ) : null}

      {asking ? (
        <ConfirmDialog
          title={`Удалить навсегда ${plural(asking.length, "задачу", "задачи", "задач")}?`}
          text={`Вернуть ${asking.length === 1 ? "ее" : "их"} будет нельзя.`}
          action="Удалить"
          onConfirm={() => act(deleteForever, asking)}
          onClose={() => setAsking(null)}
        />
      ) : null}
    </section>
  );
}

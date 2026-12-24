import type { CSSProperties } from "react";
import { Skeleton } from "@/components/ui/Skeleton";

const LONG_TEXT = 20_000; // дальше разбор занимает десятки секунд

/** Пока модель думает: заготовка будущего результата на тех же местах. */
export function Waiting({ textLength }: { textLength: number }) {
  return (
    <div className="waiting">
      <div className="summary glass arrive">
        <p className="h2">Обрабатываем текст встречи</p>
        {textLength > LONG_TEXT ? <p>Текст длинный, это может занять до минуты.</p> : null}
        <div className="bones">
          <Skeleton width="92%" height={16} />
          <Skeleton width="64%" height={16} />
        </div>
      </div>
      <div className="tasks">
        {["46%", "58%", "38%"].map((width, index) => (
          <div
            key={width}
            className="task-bone glass arrive"
            style={{ "--i": index + 1 } as CSSProperties}
          >
            <Skeleton width={width} height={14} />
            <Skeleton width={90} height={26} />
          </div>
        ))}
      </div>
    </div>
  );
}

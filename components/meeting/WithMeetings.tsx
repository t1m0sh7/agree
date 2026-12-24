"use client";

import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { reloadMeetings, useMeetings } from "@/lib/client/store/meetings";
import type { Meeting } from "@/lib/client/store/types";
import { PageHead } from "./PageHead";
import "./meeting.css";

/** Ждет, пока встречи загрузятся, и только потом рисует страницу. */
export function WithMeetings({ title, children }: { title: string; children: (meetings: Meeting[]) => ReactNode }) {
  const { status, meetings } = useMeetings();
  if (status === "ready") return children(meetings);

  return (
    <section className="view" aria-busy={status === "loading"}>
      <PageHead title={title} />
      {status === "loading" ? (
        <div className="list rows-loading" role="status" aria-label="Загружаем встречи">
          {[0, 1, 2].map((row) => (
            <div key={row} className="row-loading glass">
              <Skeleton width="45%" />
            </div>
          ))}
        </div>
      ) : (
        <div className="empty glass" role="alert">
          <p>Не удалось загрузить встречи. Проверьте интернет и попробуйте еще раз</p>
          <button type="button" className="btn main" onClick={() => reloadMeetings()}>
            <span className="tx">Повторить</span>
          </button>
        </div>
      )}
    </section>
  );
}

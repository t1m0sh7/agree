"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { reloadMeetings, useMeetings } from "@/lib/client/store/meetings";
import { useSession } from "@/lib/client/store/session";
import type { Meeting } from "@/lib/client/store/types";
import { PageHead } from "./PageHead";
import { SignInAgain } from "./SignInAgain";
import "./meeting.css";

/** Ждет, пока встречи загрузятся, и только потом рисует страницу. */
export function WithMeetings({ title, children }: { title: string; children: (meetings: Meeting[]) => ReactNode }) {
  const { status, meetings, problem } = useMeetings();
  const session = useSession();
  const isExpired = session.status === "guest" && session.isExpired;
  // При долгой загрузке шапка приезжает вместе с заготовкой списка: второй раз подряд ее не двигаем.
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    if (status !== "loading") return;
    const timer = setTimeout(() => setIsSlow(true), 250);
    return () => clearTimeout(timer);
  }, [status]);

  if (status === "ready" && isExpired) {
    return (
      <section className="view">
        <PageHead title={title} />
        <SignInAgain />
      </section>
    );
  }
  if (status === "ready") return <div className={isSlow ? "head-is-here" : undefined}>{children(meetings)}</div>;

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
          <p>{problem}</p>
          <button type="button" className="btn main" onClick={() => reloadMeetings()}>
            <span className="tx">Повторить</span>
          </button>
        </div>
      )}
    </section>
  );
}

"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { PageHead } from "@/components/meeting/PageHead";
import { WithMeetings } from "@/components/meeting/WithMeetings";
import { formatDay } from "@/lib/client/dates";
import { liveTasks } from "@/lib/client/store/meeting";
import { useSession } from "@/lib/client/store/session";
import { useTeam } from "@/lib/client/store/team";
import type { Meeting } from "@/lib/client/store/types";
import "./history.css";

export function HistoryView() {
  return <WithMeetings title="История">{(meetings) => <History meetings={meetings} />}</WithMeetings>;
}

function History({ meetings }: { meetings: Meeting[] }) {
  const isGuest = useSession().status === "guest";
  const members = useTeam().team?.members ?? [];

  /** Автора называем, только если это коллега и он все еще в команде. */
  function teamNote({ isMine, authorId }: Meeting): string {
    const author = isMine ? undefined : members.find(({ userId }) => userId === authorId);
    return author ? `Команда, ${author.email}` : "Команда";
  }

  return (
    <section className="view">
      <PageHead
        title="История"
        sub={meetings.length > 0 && isGuest ? "Встречи хранятся только в этом браузере" : null}
      />
      {meetings.length > 0 ? (
        <ol className="list">
          {meetings.map((meeting, index) => (
            <li key={meeting.id} className="arrive" style={{ "--i": Math.min(index, 8) } as CSSProperties}>
              <Link className="meeting-row glass" href={`/meetings/${meeting.id}`}>
                <time dateTime={meeting.date}>{formatDay(meeting.date)}</time>
                <span className="name">
                  {meeting.title}
                  {meeting.teamId ? <small>{teamNote(meeting)}</small> : null}
                </span>
                <span className="n">{progress(meeting)}</span>
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <div className="empty glass arrive">
          <p>Здесь появятся встречи, которые вы обработаете</p>
          <Link className="btn main" href="/">
            <span className="tx">Новая встреча</span>
          </Link>
        </div>
      )}
    </section>
  );
}

function progress(meeting: Meeting): string {
  const tasks = liveTasks(meeting);
  if (tasks.length === 0) return "без задач";
  return `сделано ${tasks.filter(({ done }) => done).length} из ${tasks.length}`;
}

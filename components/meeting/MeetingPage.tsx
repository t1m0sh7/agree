"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/tasks/ConfirmDialog";
import { Fold } from "@/components/ui/Fold";
import { Icon } from "@/components/ui/Icon";
import { formatDay } from "@/lib/client/dates";
import { removeMeeting, shareWithTeam } from "@/lib/client/store/meetings";
import { notify } from "@/lib/client/store/notice";
import { useTeam } from "@/lib/client/store/team";
import type { Meeting } from "@/lib/client/store/types";
import { MeetingView } from "./MeetingView";
import { PageHead } from "./PageHead";
import { WithMeetings } from "./WithMeetings";
import "./meeting.css";

export function MeetingPage({ id }: { id: string }) {
  const [isRemoved, setIsRemoved] = useState(false);

  return (
    <WithMeetings title="Встреча">
      {(meetings) => {
        const meeting = meetings.find((item) => item.id === id);
        if (meeting) return <Page meeting={meeting} onRemove={() => setIsRemoved(true)} />;
        return isRemoved ? null : <NotFound />; // удалили сами: страница уже уходит в историю
      }}
    </WithMeetings>
  );
}

function Page({ meeting, onRemove }: { meeting: Meeting; onRemove: () => void }) {
  const router = useRouter();
  const [isAsking, setIsAsking] = useState(false);
  const [isTextOpen, setIsTextOpen] = useState(false);

  async function remove() {
    onRemove();
    router.replace("/history");
    if (await removeMeeting(meeting.id)) notify("Встреча удалена");
  }

  return (
    <section className="view">
      <PageHead title={meeting.title} sub={formatDay(meeting.date)}>
        {meeting.isMine === false ? null : <ShareButton meeting={meeting} />}
        <button type="button" className="btn quiet" onClick={() => setIsAsking(true)}>
          <Icon name="bin" />
          <span className="tx">Удалить встречу</span>
        </button>
      </PageHead>

      <MeetingView meetingId={meeting.id} />

      <section className="transcript glass">
        <button
          type="button"
          aria-expanded={isTextOpen}
          aria-controls="transcript"
          onClick={() => setIsTextOpen(!isTextOpen)}
        >
          <span>Текст встречи</span>
          <Icon name="down" />
        </button>
        <Fold open={isTextOpen} id="transcript">
          <p>{meeting.transcript}</p>
        </Fold>
      </section>

      {isAsking ? (
        <ConfirmDialog
          title="Удалить встречу?"
          text="Резюме, задачи и текст встречи удалятся навсегда."
          action="Удалить"
          onConfirm={remove}
          onClose={() => setIsAsking(false)}
        />
      ) : null}
    </section>
  );
}

/** Встреча личная, пока автор сам не открыл ее команде. */
function ShareButton({ meeting }: { meeting: Meeting }) {
  const { team } = useTeam();
  if (!team) return null;
  const isShared = meeting.teamId !== null;

  async function toggle() {
    if (await shareWithTeam(meeting.id, isShared ? null : team!.id)) {
      notify(isShared ? "Теперь встречу видите только вы" : `Встречу видит команда «${team!.name}»`);
    }
  }

  return (
    <button type="button" className="btn quiet" aria-pressed={isShared} onClick={toggle}>
      <Icon name="team" />
      <span className="tx">{isShared ? "Закрыть от команды" : "Открыть команде"}</span>
    </button>
  );
}

function NotFound() {
  return (
    <section className="view">
      <PageHead title="Встреча не найдена" />
      <div className="empty glass">
        <p>Возможно, ее удалили или она сохранена в другом браузере</p>
        <Link className="btn main" href="/history">
          <span className="tx">Все встречи</span>
        </Link>
      </div>
    </section>
  );
}

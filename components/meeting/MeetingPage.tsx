"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { ConfirmDialog } from "@/components/tasks/ConfirmDialog";
import { Fold } from "@/components/ui/Fold";
import { Icon } from "@/components/ui/Icon";
import { formatDay } from "@/lib/client/dates";
import { removeMeeting, renameMeeting, shareWithTeam } from "@/lib/client/store/meetings";
import { notify } from "@/lib/client/store/notice";
import { useSession } from "@/lib/client/store/session";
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
  const [isRenaming, setIsRenaming] = useState(false);
  const [wasRenamed, setWasRenamed] = useState(false); // шапка вернулась: второй раз она не выезжает
  const canRemove = useCanRemove(meeting);

  function closeName() {
    flushSync(() => {
      setIsRenaming(false);
      setWasRenamed(true);
    });
    document.getElementById("rename")?.focus({ preventScroll: true });
  }

  async function remove() {
    onRemove();
    router.replace("/history");
    if (await removeMeeting(meeting.id)) notify("Встреча удалена");
  }

  return (
    <section className="view">
      <div className={wasRenamed ? "head-is-here" : undefined}>
        <Fold open={isRenaming}>
          <RenameForm meeting={meeting} onClose={closeName} />
        </Fold>
        <Fold open={!isRenaming}>
          <PageHead title={meeting.title} sub={formatDay(meeting.date)}>
            <button type="button" id="rename" className="btn quiet" onClick={() => setIsRenaming(true)}>
              <Icon name="edit" />
              <span className="tx">Переименовать</span>
            </button>
            {meeting.isMine === false ? null : <ShareButton meeting={meeting} />}
            {canRemove ? (
              <button type="button" className="btn quiet" onClick={() => setIsAsking(true)}>
                <Icon name="bin" />
                <span className="tx">Удалить встречу</span>
              </button>
            ) : null}
          </PageHead>
        </Fold>
      </div>

      <MeetingView meeting={meeting} />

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

      <ConfirmDialog
        open={isAsking}
        title="Удалить встречу?"
        text="Резюме, задачи и текст встречи удалятся навсегда."
        action="Удалить"
        onConfirm={remove}
        onClose={() => setIsAsking(false)}
      />
    </section>
  );
}

/** Те же права, что в базе: общую встречу удаляет ее автор или владелец команды. */
function useCanRemove({ teamId, isMine }: Meeting): boolean {
  const { team } = useTeam();
  const session = useSession();
  if (teamId === null || isMine !== false) return true;
  return session.status === "user" && team?.id === teamId && team.ownerId === session.id;
}

function RenameForm({ meeting, onClose }: { meeting: Meeting; onClose: () => void }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = String(new FormData(event.currentTarget).get("title")).trim();
    if (title && title !== meeting.title) void renameMeeting(meeting.id, title);
    onClose(); // пустое название не сохраняем: остается прежнее
  }

  return (
    <form
      className="rename glass"
      onSubmit={submit}
      onKeyDown={(event) => event.key === "Escape" && onClose()}
    >
      <input name="title" aria-label="Название встречи" defaultValue={meeting.title} maxLength={200} autoFocus autoComplete="off" />
      <button type="button" className="btn quiet" onClick={onClose}>
        <span className="tx">Отмена</span>
      </button>
      <button type="submit" className="btn main">
        <span className="tx">Сохранить</span>
      </button>
    </form>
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

"use client";

import { useState, type FormEvent } from "react";
import { CopyButton } from "@/components/meeting/CopyButton";
import { ConfirmDialog } from "@/components/tasks/ConfirmDialog";
import { Fold } from "@/components/ui/Fold";
import { explainError } from "@/lib/client/auth-messages";
import { reloadMeetings } from "@/lib/client/store/meetings";
import { loadSupabase } from "@/lib/client/store/session";
import { reloadTeam, useTeam } from "@/lib/client/store/team";
import type { Team, TeamMember } from "@/lib/supabase/team";
import { LoadingPanel } from "./LoadingPanel";

type TeamApi = typeof import("@/lib/supabase/team");
type Client = Awaited<ReturnType<typeof loadSupabase>>;
/** Действие с командой: ждем базу, потому что права решает она. */
type Run = (action: (api: TeamApi, client: Client) => Promise<void>) => Promise<void>;

export function TeamPanel({ userId }: { userId: string }) {
  const { status, team } = useTeam();
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const run: Run = async (action) => {
    setIsBusy(true);
    setProblem(null);
    try {
      await action(await import("@/lib/supabase/team"), await loadSupabase());
      await Promise.all([reloadTeam(), reloadMeetings()]); // с командой меняются и общие встречи
    } catch (error) {
      setProblem(explainError(error));
    }
    setIsBusy(false);
  };

  if (status === "loading") return <LoadingPanel />;
  return (
    <div className="panel glass arrive" aria-busy={isBusy}>
      {status === "failed" ? (
        <>
          <h2>Команда</h2>
          <p>Не удалось загрузить команду</p>
          <button type="button" className="btn quiet" onClick={() => reloadTeam()}>
            <span className="tx">Повторить</span>
          </button>
        </>
      ) : team ? (
        <Members team={team} userId={userId} isBusy={isBusy} run={run} />
      ) : (
        <NewTeam isBusy={isBusy} run={run} />
      )}
      <div role="alert">
        <Fold open={problem !== null}>
          <p className="problem">{problem}</p>
        </Fold>
      </div>
    </div>
  );
}

function NewTeam({ isBusy, run }: { isBusy: boolean; run: Run }) {
  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name")).trim();
    if (name) void run((api, client) => api.createTeam(client, name));
  }

  return (
    <>
      <h2>Команда</h2>
      <p>Встречи остаются личными, пока вы сами не откроете их команде</p>
      <form className="field-line" onSubmit={create}>
        <input name="name" aria-label="Название команды" placeholder="Название команды" maxLength={60} required autoComplete="off" />
        <button type="submit" className="btn main" disabled={isBusy}>
          <span className="tx">Создать</span>
        </button>
      </form>
    </>
  );
}

type MembersProps = { team: Team; userId: string; isBusy: boolean; run: Run };

function Members({ team, userId, isBusy, run }: MembersProps) {
  const isOwner = team.ownerId === userId;
  const isAlone = team.members.length === 1;
  const [link, setLink] = useState<string | null>(null);
  const [question, setQuestion] = useState<{ title: string; text: string; action: string; confirm: () => void } | null>(null);

  const invite = () =>
    run(async (api, client) => {
      setLink(`${location.origin}/invite/${await api.createInvite(client, team.id)}`);
    });

  const askTransfer = ({ userId: id, email }: TeamMember) =>
    setQuestion({
      title: "Передать права?",
      text: `Владельцем станет ${email}, вы останетесь участником.`,
      action: "Передать",
      confirm: () => run((api, client) => api.transferOwnership(client, team.id, id)),
    });

  const askRemove = ({ userId: id, email }: TeamMember) =>
    setQuestion({
      title: "Убрать из команды?",
      text: `${email} сразу перестанет видеть общие встречи.`,
      action: "Убрать",
      confirm: () => run((api, client) => api.removeMember(client, team.id, id)),
    });

  const askLeave = () =>
    setQuestion({
      title: "Выйти из команды?",
      // Последний участник забирает свои встречи, а чужие база удаляет вместе с командой.
      text:
        isAlone
          ? "Команда удалится. Ваши встречи останутся у вас, а встречи тех, кто ушел раньше, удалятся навсегда."
          : "Вы перестанете видеть общие встречи, даже те, что открыли сами. Личные останутся у вас.",
      action: "Выйти",
      confirm: () => run((api, client) => api.leaveTeam(client, team.id)),
    });

  return (
    <>
      <h2>{team.name}</h2>
      <ul className="members">
        {team.members.map((member) => (
          <li key={member.userId}>
            <span>
              {member.email}
              <small>
                {member.role === "owner" ? "владелец" : "участник"}
                {member.userId === userId ? ", это вы" : ""}
              </small>
            </span>
            {isOwner && member.userId !== userId ? (
              <>
                <button type="button" className="btn quiet" disabled={isBusy} onClick={() => askTransfer(member)}>
                  <span className="tx">Сделать владельцем</span>
                </button>
                <button type="button" className="btn quiet" disabled={isBusy} onClick={() => askRemove(member)}>
                  <span className="tx">Убрать</span>
                </button>
              </>
            ) : null}
          </li>
        ))}
      </ul>

      <Fold open={link !== null}>
        <div className="field-line">
          <input
            readOnly
            value={link ?? ""}
            aria-label="Ссылка-приглашение"
            onFocus={(event) => event.currentTarget.select()}
          />
          <CopyButton text={link ?? ""} label="Скопировать" />
        </div>
        <p>Ссылка на одного человека, действует 7 дней</p>
      </Fold>

      <div className="panel-row">
        {isOwner ? (
          <button type="button" className="btn main" disabled={isBusy} onClick={invite}>
            <span className="tx">{link ? "Еще одна ссылка" : "Пригласить"}</span>
          </button>
        ) : null}
        {isOwner && !isAlone ? null : (
          <button type="button" className="btn quiet" disabled={isBusy} onClick={askLeave}>
            <span className="tx">Выйти из команды</span>
          </button>
        )}
      </div>
      {isOwner && !isAlone ? <p>Чтобы выйти из команды, сначала передайте права</p> : null}

      <ConfirmDialog
        open={question !== null}
        title={question?.title ?? ""}
        text={question?.text ?? ""}
        action={question?.action ?? ""}
        onConfirm={() => question?.confirm()}
        onClose={() => setQuestion(null)}
      />
    </>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PageHead } from "@/components/meeting/PageHead";
import { explainError } from "@/lib/client/auth-messages";
import { reloadMeetings } from "@/lib/client/store/meetings";
import { notify } from "@/lib/client/store/notice";
import { loadSupabase, startSession, useSession } from "@/lib/client/store/session";
import { reloadTeam } from "@/lib/client/store/team";
import { isSupabaseEnabled } from "@/lib/supabase/enabled";
import type { Invite } from "@/lib/supabase/team";
import { LoadingPanel } from "./LoadingPanel";
import { NoAccounts } from "./NoAccounts";
import "./account.css";

type State = { status: "loading" } | { status: "ready"; invite: Invite } | { status: "member"; teamName: string } | { status: "problem"; text: string };

const loadTeamApi = () => Promise.all([loadSupabase(), import("@/lib/supabase/team")]);

/** Приглашение в команду: сначала показываем, куда зовут, и вступаем только после согласия. */
export function InviteView({ token }: { token: string }) {
  const router = useRouter();
  const session = useSession().status;
  const [state, setState] = useState<State>({ status: "loading" });
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => void startSession(), []);

  useEffect(() => {
    if (!isSupabaseEnabled || session !== "user") return;
    let isCurrent = true;
    findInvite(token).then((next) => isCurrent && setState(next));
    return () => {
      isCurrent = false;
    };
  }, [session, token]);

  async function accept(teamName: string) {
    setIsBusy(true);
    try {
      const [client, { acceptInvite }] = await loadTeamApi();
      await acceptInvite(client, token);
      await Promise.all([reloadTeam(), reloadMeetings()]);
      notify(`Вы в команде «${teamName}»`);
      router.replace("/history");
    } catch (error) {
      setState({ status: "problem", text: explainError(error) });
    }
    setIsBusy(false);
  }

  if (!isSupabaseEnabled) return <NoAccounts />;
  if (session === "guest") {
    return (
      <Card title="Вас зовут в команду" text="Войдите или создайте аккаунт, и приглашение откроется">
        <Link className="btn main" href={`/login?new&next=/invite/${token}`}>
          <span className="tx">Создать аккаунт</span>
        </Link>
        <Link className="btn quiet" href={`/login?next=/invite/${token}`}>
          <span className="tx">Войти</span>
        </Link>
      </Card>
    );
  }
  if (state.status === "loading") {
    return (
      <section className="view">
        <PageHead title="Приглашение" />
        <LoadingPanel />
      </section>
    );
  }
  if (state.status === "problem") {
    return (
      <Card title="Приглашение не сработало" text={state.text}>
        <Link className="btn main" href="/">
          <span className="tx">На главную</span>
        </Link>
      </Card>
    );
  }

  if (state.status === "member") {
    return (
      <Card title="Вы уже в этой команде" text={`Встречи команды «${state.teamName}» лежат в истории вместе с вашими`}>
        <Link className="btn main" href="/history">
          <span className="tx">Открыть историю</span>
        </Link>
      </Card>
    );
  }

  const { teamName } = state.invite;
  return (
    <Card
      title={`Команда «${teamName}»`}
      text="Вы увидите встречи, которые открыли команде. Ваши личные встречи никто не увидит, пока вы сами их не откроете"
    >
      <button type="button" className="btn main" disabled={isBusy} onClick={() => accept(teamName)}>
        <span className="tx">Вступить</span>
      </button>
      <Link className="btn quiet" href="/">
        <span className="tx">Не сейчас</span>
      </Link>
    </Card>
  );
}

async function findInvite(token: string): Promise<State> {
  try {
    const [client, { acceptInvite, getInvite, getTeam }] = await loadTeamApi();
    const team = await getTeam(client);
    if (team) {
      // Команда у человека одна. База отвечает без ошибки, только если приглашение в нее же, и ничего не меняет.
      await acceptInvite(client, token);
      return { status: "member", teamName: team.name };
    }
    const invite = await getInvite(client, token);
    if (invite?.state === "ok") return { status: "ready", invite };
    return { status: "problem", text: explainError(new Error(`invite_${invite?.state ?? "not_found"}`)) };
  } catch (error) {
    return { status: "problem", text: explainError(error) };
  }
}

function Card({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <section className="view">
      <PageHead title="Приглашение" />
      <div className="panel glass arrive">
        <h2>{title}</h2>
        <p>{text}</p>
        <div className="panel-row">{children}</div>
      </div>
    </section>
  );
}

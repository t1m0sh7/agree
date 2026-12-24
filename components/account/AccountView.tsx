"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PageHead } from "@/components/meeting/PageHead";
import { ConfirmDialog } from "@/components/tasks/ConfirmDialog";
import { Fold } from "@/components/ui/Fold";
import { explainError, explainResponse } from "@/lib/client/auth-messages";
import { plural } from "@/lib/client/plural";
import { notify } from "@/lib/client/store/notice";
import { forgetSignIn, getAccessToken, loadSupabase, startSession, useSession } from "@/lib/client/store/session";
import { forgetUnfinished, unsavedMeeting } from "@/lib/client/store/unfinished";
import { useTeam } from "@/lib/client/store/team";
import { isSupabaseEnabled } from "@/lib/supabase/enabled";
import type { Team } from "@/lib/supabase/team";
import { LoadingPanel } from "./LoadingPanel";
import { NoAccounts } from "./NoAccounts";
import { TeamPanel } from "./TeamPanel";
import { useGuestMeetings } from "./use-guest-meetings";
import "./account.css";

export function AccountView() {
  const session = useSession();
  const [isAsking, setIsAsking] = useState(false);
  useEffect(() => void startSession(), []);

  if (!isSupabaseEnabled) return <NoAccounts />;
  if (session.status === "loading") {
    return (
      <section className="view">
        <PageHead title="Аккаунт" />
        <LoadingPanel />
      </section>
    );
  }
  if (session.status === "guest") return <Guest />;
  return (
    <section className="view">
      <PageHead title="Аккаунт" sub={session.email}>
        <button type="button" className="btn quiet" onClick={() => (unsavedMeeting() ? setIsAsking(true) : signOut())}>
          <span className="tx">Выйти</span>
        </button>
      </PageHead>
      <GuestMeetingsPanel />
      <TeamPanel userId={session.id} />
      <DeletePanel />
      <ConfirmDialog
        open={isAsking}
        title="Выйти из аккаунта?"
        text="Последняя встреча не сохранена. После выхода она удалится навсегда."
        action="Выйти"
        onConfirm={signOut}
        onClose={() => setIsAsking(false)}
      />
    </section>
  );
}

function Guest() {
  return (
    <section className="view">
      <PageHead title="Аккаунт" />
      <div className="panel glass arrive">
        <h2>Сохраните встречи в аккаунте</h2>
        <p>Сейчас они только в этом браузере. С аккаунтом они откроются на любом устройстве, а нужные можно показать команде</p>
        <div className="panel-row">
          <Link className="btn main" href="/login?new">
            <span className="tx">Создать аккаунт</span>
          </Link>
          <Link className="btn quiet" href="/login">
            <span className="tx">Войти</span>
          </Link>
        </div>
      </div>
    </section>
  );
}

function GuestMeetingsPanel() {
  const { count, isMoving, move } = useGuestMeetings();
  return (
    <Fold open={count > 0}>
      <div className="panel guest-panel glass arrive">
        <h2>В этом браузере еще {plural(count, "встреча", "встречи", "встреч")}</h2>
        <p>Вы сделали их до входа. После переноса они будут видны на всех ваших устройствах</p>
        <button type="button" className="btn main" disabled={isMoving} onClick={move}>
          <span className="tx">{isMoving ? "Переносим" : "Перенести в аккаунт"}</span>
        </button>
      </div>
    </Fold>
  );
}

function DeletePanel() {
  const router = useRouter();
  const [isAsking, setIsAsking] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const { team } = useTeam();
  // Отказ относится к команде, какой она была: передали права, и он больше не верен.
  const [failure, setFailure] = useState<{ text: string; team: Team | null } | null>(null);
  const problem = failure?.team === team ? failure?.text : undefined;

  async function remove() {
    setIsBusy(true);
    setFailure(null);
    const text = await deleteAccount();
    setIsBusy(false);
    if (text) return setFailure({ text, team });
    notify("Аккаунт удален");
    router.replace("/");
  }

  return (
    <div className="panel glass arrive">
      <h2>Удаление аккаунта</h2>
      <p>Ваши личные встречи и задачи удалятся навсегда. Встречи, которые вы открыли команде, останутся у нее</p>
      <button type="button" className="btn quiet" disabled={isBusy} onClick={() => setIsAsking(true)}>
        <span className="tx">{isBusy ? "Удаляем" : "Удалить аккаунт"}</span>
      </button>
      <div role="alert">
        <Fold open={Boolean(problem)}>
          <p className="problem">{problem}</p>
        </Fold>
      </div>
      <ConfirmDialog
        open={isAsking}
        title="Удалить аккаунт?"
        text="Личные встречи удалятся навсегда. Если в команде кроме вас никого нет, она удалится вместе со своими встречами."
        action="Удалить аккаунт"
        onConfirm={remove}
        onClose={() => setIsAsking(false)}
      />
    </div>
  );
}

/** Возвращает сообщение о проблеме или null, если аккаунт удален. */
async function deleteAccount(): Promise<string | null> {
  try {
    const response = await fetch("/api/account/delete", {
      method: "POST",
      headers: { Authorization: `Bearer ${await getAccessToken()}` },
    });
    if (!response.ok) return explainResponse(await response.json());
    await signOut();
    return null;
  } catch (error) {
    return explainError(error);
  }
}

async function signOut() {
  const { auth } = await loadSupabase();
  forgetSignIn();
  await auth.signOut({ scope: "local" }); // остальные устройства остаются в аккаунте
  forgetUnfinished();
}

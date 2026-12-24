"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PageHead } from "@/components/meeting/PageHead";
import { ConfirmDialog } from "@/components/tasks/ConfirmDialog";
import { explainError, explainResponse } from "@/lib/client/auth-messages";
import { plural } from "@/lib/client/plural";
import { resetAnalysis } from "@/lib/client/store/analysis";
import { clearDraft } from "@/lib/client/store/draft";
import { notify } from "@/lib/client/store/notice";
import { getAccessToken, loadSupabase, startSession, useSession } from "@/lib/client/store/session";
import { isSupabaseEnabled } from "@/lib/supabase/enabled";
import { LoadingPanel } from "./LoadingPanel";
import { NoAccounts } from "./NoAccounts";
import { TeamPanel } from "./TeamPanel";
import { useGuestMeetings } from "./use-guest-meetings";
import "./account.css";

export function AccountView() {
  const session = useSession();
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
        <button type="button" className="btn quiet" onClick={signOut}>
          <span className="tx">Выйти</span>
        </button>
      </PageHead>
      <GuestMeetingsPanel />
      <TeamPanel userId={session.id} />
      <DeletePanel />
    </section>
  );
}

function Guest() {
  return (
    <section className="view">
      <PageHead title="Аккаунт" />
      <div className="panel glass arrive">
        <h2>Встречи не потеряются</h2>
        <p>Сейчас они хранятся только в этом браузере. С аккаунтом их видно с любого устройства, а нужные можно открыть команде</p>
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
  if (count === 0) return null;
  return (
    <div className="panel glass arrive">
      <h2>В этом браузере еще {plural(count, "встреча", "встречи", "встреч")}</h2>
      <p>Вы сделали их до входа. После переноса они будут видны на всех ваших устройствах</p>
      <button type="button" className="btn main" disabled={isMoving} onClick={move}>
        <span className="tx">{isMoving ? "Переносим" : "Перенести в аккаунт"}</span>
      </button>
    </div>
  );
}

function DeletePanel() {
  const router = useRouter();
  const [isAsking, setIsAsking] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function remove() {
    setIsBusy(true);
    setProblem(null);
    const failure = await deleteAccount();
    setIsBusy(false);
    if (failure) return setProblem(failure);
    notify("Аккаунт удален");
    router.replace("/");
  }

  return (
    <div className="panel glass arrive">
      <h2>Удаление аккаунта</h2>
      <p>Ваши личные встречи и задачи удалятся насовсем. Встречи, которые вы открыли команде, останутся у нее</p>
      <button type="button" className="btn quiet" disabled={isBusy} onClick={() => setIsAsking(true)}>
        <span className="tx">{isBusy ? "Удаляем" : "Удалить аккаунт"}</span>
      </button>
      <div role="alert">{problem ? <p className="problem">{problem}</p> : null}</div>
      {isAsking ? (
        <ConfirmDialog
          title="Удалить аккаунт?"
          text="Личные встречи исчезнут навсегда. Если в команде кроме вас никого нет, она удалится вместе со своими встречами."
          action="Удалить аккаунт"
          onConfirm={remove}
          onClose={() => setIsAsking(false)}
        />
      ) : null}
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
  await auth.signOut({ scope: "local" }); // остальные устройства остаются в аккаунте
  clearDraft(); // текст и разбор не должны достаться следующему человеку за этим компьютером
  resetAnalysis();
}

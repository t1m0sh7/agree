import { useEffect } from "react";
import { isSupabaseEnabled } from "@/lib/supabase/enabled";
import type { Team } from "@/lib/supabase/team";
import { loadSupabase, session, startSession, useSession } from "./session";
import { createValue, useValue } from "./value";

type State = { status: "loading" | "ready" | "failed"; team: Team | null };

const state = createValue<State>({ status: "loading", team: null });
let owner: string | null = null; // чья команда сейчас в state

export async function reloadTeam(): Promise<void> {
  const current = session.get();
  owner = current.status === "user" ? current.id : null;
  const asked = owner;
  if (!asked) return state.set({ status: "ready", team: null });
  try {
    const [client, { getTeam }] = await Promise.all([loadSupabase(), import("@/lib/supabase/team")]);
    const team = await getTeam(client);
    if (owner === asked) state.set({ status: "ready", team });
  } catch {
    if (owner === asked) state.set({ status: "failed", team: null });
  }
}

/** Команда вошедшего человека. У гостя ее нет. */
export function useTeam(): State {
  const current = useSession();
  const userId = current.status === "user" ? current.id : null;
  useEffect(() => {
    if (!isSupabaseEnabled) return;
    void startSession();
    if (userId === owner && state.get().status === "ready") return;
    state.set({ status: "loading", team: null });
    void reloadTeam();
  }, [userId]);
  return useValue(state);
}

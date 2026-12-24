// Кто вошел. Библиотеку Supabase загружаем, только если для сайта заданы ключи.
import { isSupabaseEnabled } from "@/lib/supabase/enabled";
import { createValue, useValue } from "./value";

export type Session =
  | { status: "loading" }
  | { status: "guest"; isExpired?: boolean } // isExpired: сам не выходил, вход перестал действовать
  | { status: "user"; id: string; email: string };

export const session = createValue<Session>({ status: "loading" });
export const useSession = () => useValue(session);

export const loadSupabase = async () => (await import("@/lib/supabase/client")).getSupabase();

// Метка «здесь был вход». Пропал вход, а метка осталась: значит, человек из аккаунта не выходил.
const SIGNED_IN_KEY = "dogovorilis:signed-in";

/** Человек выходит сам. Вызывать до выхода. */
export function forgetSignIn() {
  try {
    localStorage.removeItem(SIGNED_IN_KEY);
  } catch {
    // хранилище закрыто: метки в нем нет
  }
}

/** Вход истек, а входить снова человек не хочет: дальше он обычный гость. */
export function stayGuest() {
  forgetSignIn();
  session.set({ status: "guest" });
}

function guest(): Session {
  try {
    return { status: "guest", isExpired: localStorage.getItem(SIGNED_IN_KEY) !== null };
  } catch {
    return { status: "guest" };
  }
}

function rememberSignIn() {
  try {
    localStorage.setItem(SIGNED_IN_KEY, "1");
  } catch {
    // без метки не сможем напомнить о входе, остальное работает
  }
}

let started: Promise<void> | null = null;

export function startSession(): Promise<void> {
  started ??= start();
  return started;
}

async function start() {
  if (!isSupabaseEnabled) return session.set({ status: "guest" });
  try {
    const { auth } = await loadSupabase();
    const { data } = await auth.getSession();
    show(data.session?.user);
    auth.onAuthStateChange((_event, next) => show(next?.user));
  } catch {
    session.set(guest()); // вход недоступен: сайт работает как у гостя
    started = null; // следующая страница попробует еще раз
  }
}

function show(user?: { id: string; email?: string }) {
  const current = session.get();
  if (user ? current.status === "user" && current.id === user.id : current.status === "guest") return;
  if (user) rememberSignIn();
  session.set(user ? { status: "user", id: user.id, email: user.email ?? "" } : guest());
}

/** Ключ доступа для своих запросов к серверу. У гостя его нет. */
export async function getAccessToken(): Promise<string | null> {
  if (!isSupabaseEnabled) return null;
  try {
    const { auth } = await loadSupabase();
    return (await auth.getSession()).data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

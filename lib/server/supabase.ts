import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";

const TIMEOUT_MS = 3_000; // зависшая база не должна съесть время, отведенное модели

/** Клиент с секретным ключом: правила доступа на него не действуют. Только для сервера. null: ключей нет. */
export function getAdminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) return null;
  return createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) }) },
  });
}

/** Кто прислал запрос. Токен проверяет Supabase, самому токену не верим. null: гость или токен недействителен. */
export async function readUser(admin: SupabaseClient, request: Request): Promise<User | null> {
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return null;
  return (await admin.auth.getUser(token)).data.user;
}

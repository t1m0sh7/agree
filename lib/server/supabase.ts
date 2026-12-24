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

/**
 * Кто прислал запрос. Токен проверяет Supabase, самому токену не верим.
 * null: гость или токен недействителен. Если Supabase не смог проверить токен, бросает ошибку.
 */
export async function readUser(admin: SupabaseClient, request: Request): Promise<User | null> {
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error && !isRejected(error.status)) throw error;
  return data.user;
}

/** 4xx: токен проверен и не подошел. 429, 5xx и обрыв сети ничего о токене не говорят. */
const isRejected = (status = 0) => status >= 400 && status < 500 && status !== 429;

/** Метка ошибки для лога. Текст ошибки не пишем: в нем могут быть личные данные. */
export function errorLabel(error: unknown): string {
  const { name, status, code } = error as { name?: string; status?: number; code?: string };
  return [name, status, code].filter(Boolean).join(" ") || "нет ответа";
}

// Сколько встреч можно разобрать за день. Счетчики лежат в базе, чтобы перезапуск сервера их не обнулял.
import { createHmac } from "node:crypto";
import { isIPv6 } from "node:net";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ApiErrorCode, TranscribeErrorCode } from "@/lib/schema";
import { returnToMemory, takeFromMemory } from "./memory-limit";
import { errorLabel, getAdminClient, readUser } from "./supabase";

export const GUEST_LIMIT = 3;
export const USER_LIMIT = 20;
// На весь сайт: ограничивает расход. Последние 40 разборов гостям недоступны,
// чтобы они не могли отключить сервис вошедшим.
const TOTAL_LIMIT = 100;
const TOTAL_LIMIT_FOR_GUESTS = 60;

type Attempt = {
  denied: ApiErrorCode | null;
  giveBack: () => Promise<void>; // модель не работала: попытка не считается
};

const FREE: Attempt = { denied: null, giveBack: async () => {} };

/** Занимает одну попытку. Без ключей Supabase лимитов нет, при сбое базы считаем в памяти. */
export async function takeAttempt(request: Request): Promise<Attempt> {
  const admin = getAdminClient();
  if (!admin) return FREE;

  const address = hashAddress(request);
  try {
    const user = await readUser(admin, request);
    const subject = user ? `user:${user.id}` : `ip:${address}`;
    const { data, error } = await admin.rpc("take_summary", {
      p_subject: subject,
      p_limit: user ? USER_LIMIT : GUEST_LIMIT,
      p_total_limit: user ? TOTAL_LIMIT : TOTAL_LIMIT_FOR_GUESTS,
    });
    if (error) throw error;

    if (data === "total") return { ...FREE, denied: "service_limit" };
    if (data === "subject") return { ...FREE, denied: user ? "user_limit" : "guest_limit" };
    return {
      denied: null,
      giveBack: async () => {
        const { error } = await admin.rpc("return_summary", { p_subject: subject, p_total: "total" });
        if (error) console.error("[limits] попытка не возвращена", errorLabel(error));
      },
    };
  } catch (error) {
    console.error("[limits] база недоступна, считаем в памяти", errorLabel(error));
    if (!takeFromMemory(address)) return { ...FREE, denied: "rate_limited" };
    return { denied: null, giveBack: async () => returnToMemory(address) };
  }
}

// Расшифровка дороже разбора, поэтому у нее свои счетчики, а при сбое базы она закрыта.
export const AUDIO_LIMIT = 5;
const AUDIO_TOTAL_LIMIT = 10;
const AUDIO_TOTAL = "audio-total";

/** Занимает одну расшифровку. null: можно. */
export async function takeAudioAttempt(admin: SupabaseClient, userId: string): Promise<TranscribeErrorCode | null> {
  const { data, error } = await admin.rpc("take_summary", {
    p_subject: `audio:${userId}`,
    p_limit: AUDIO_LIMIT,
    p_total_limit: AUDIO_TOTAL_LIMIT,
    p_total: AUDIO_TOTAL,
  });
  if (error) throw error;
  if (data === "ok") return null;
  return data === "total" ? "audio_service_limit" : "audio_user_limit";
}

/** Запись до ElevenLabs не дошла, денег не взяли: возвращаем и личную, и общую попытку. */
export async function returnAudioAttempt(admin: SupabaseClient, userId: string) {
  const { error } = await admin.rpc("return_summary", { p_subject: `audio:${userId}`, p_total: AUDIO_TOTAL });
  if (error) console.error("[limits] расшифровка не возвращена", errorLabel(error));
}

/** Сам адрес не храним. Солью служит секретный ключ: без него хеш адреса не подобрать. */
function hashAddress(request: Request): string {
  const ip =
    request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  return createHmac("sha256", process.env.SUPABASE_SECRET_KEY!).update(networkOf(ip)).digest("hex");
}

/** Адресов IPv6 у одного человека миллиарды, поэтому считаем по сети: это первые 64 бита, 4 группы из 8. */
function networkOf(address: string): string {
  const ip = address.replace(/^::ffff:/i, ""); // так записывают обычный IPv4 внутри IPv6
  if (!isIPv6(ip)) return ip;
  const [start, end] = ip.split("::"); // «::» заменяет пропущенные нули
  const groups = start.split(":").filter(Boolean);
  if (end !== undefined) {
    const last = end.split(":").filter(Boolean);
    while (groups.length + last.length < 8) groups.push("0");
    groups.push(...last);
  }
  return groups.slice(0, 4).map((group) => parseInt(group, 16)).join(":");
}

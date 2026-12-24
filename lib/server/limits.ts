// Сколько встреч можно разобрать за день. Счетчики лежат в базе: у serverless-функций общей памяти нет.
import { createHmac } from "node:crypto";
import type { ApiErrorCode } from "@/lib/schema";
import { getAdminClient, readUser } from "./supabase";

export const GUEST_LIMIT = 3;
export const USER_LIMIT = 20;
const TOTAL_LIMIT = 100; // на весь сайт: ограничивает расход, даже если гость меняет адреса

type Attempt = {
  denied: ApiErrorCode | null;
  giveBack: () => Promise<void>; // разбор не удался: попытка не считается
};

const FREE: Attempt = { denied: null, giveBack: async () => {} };

/** Занимает одну попытку. Нет ключей или база не отвечает: пропускаем, разбор важнее счетчика. */
export async function takeAttempt(request: Request): Promise<Attempt> {
  const admin = getAdminClient();
  if (!admin) return FREE;
  try {
    const user = await readUser(admin, request);
    const subject = user ? `user:${user.id}` : `ip:${hashIp(request)}`;
    const { data, error } = await admin.rpc("take_summary", {
      p_subject: subject,
      p_limit: user ? USER_LIMIT : GUEST_LIMIT,
      p_total_limit: TOTAL_LIMIT,
    });
    if (error) throw error;

    if (data === "total") return { ...FREE, denied: "service_limit" };
    if (data === "subject") return { ...FREE, denied: user ? "user_limit" : "guest_limit" };
    return {
      denied: null,
      giveBack: async () => {
        const { error } = await admin.rpc("return_summary", { p_subject: subject });
        if (error) console.error("[limits] попытка не возвращена", error.code);
      },
    };
  } catch (error) {
    console.error("[limits] счетчик недоступен", (error as { code?: string }).code);
    return FREE;
  }
}

/** Сам адрес не храним. Солью служит секретный ключ: без него хеш адреса не подобрать. */
function hashIp(request: Request): string {
  const ip =
    request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  return createHmac("sha256", process.env.SUPABASE_SECRET_KEY!).update(ip).digest("hex");
}

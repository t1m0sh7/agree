import { getAdminClient, readUser } from "@/lib/server/supabase";

/**
 * Удаляет аккаунт того, чей токен пришел. Личные встречи база удаляет следом (on delete cascade),
 * общие остаются команде без автора.
 */
export async function POST(request: Request): Promise<Response> {
  const admin = getAdminClient();
  if (!admin) return errorResponse(503, "unavailable", "Аккаунты сейчас недоступны");

  try {
    const user = await readUser(admin, request);
    if (!user) return errorResponse(401, "unauthorized", "Войдите в аккаунт еще раз");

    const check = await admin.rpc("must_transfer_team", { p_user: user.id });
    if (check.error) throw check.error;
    if (check.data) {
      return errorResponse(409, "last_owner", "Сначала передайте права владельца другому участнику команды");
    }

    const { error } = await admin.auth.admin.deleteUser(user.id);
    if (error) throw error;
    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("[account/delete]", (error as { code?: string }).code);
    return errorResponse(500, "internal", "Не получилось удалить аккаунт. Попробуйте еще раз позже");
  }
}

const errorResponse = (status: number, code: string, message: string) =>
  Response.json({ error: { code, message } }, { status });

// Команда и приглашения. Права проверяет база (supabase/schema.sql).
// Отказ приходит как Error, в message код: not_allowed, already_in_team, last_owner,
// invite_not_found, invite_used, invite_expired. Русский текст подбирает страница.
import type { SupabaseClient } from "@supabase/supabase-js";

export type TeamMember = { userId: string; email: string; role: "owner" | "member" };
export type Team = { id: string; name: string; ownerId: string; members: TeamMember[] };
export type Invite = { teamName: string; state: "ok" | "expired" | "used" };

/** Команда вошедшего человека. null: он ни в одной не состоит. */
export async function getTeam(client: SupabaseClient): Promise<Team | null> {
  // Правила базы отдают только свою команду, а она у человека одна.
  const { data: team, error } = await client.from("teams").select("id, name").maybeSingle();
  if (error) throw error;
  if (!team) return null;

  const rows = await call<{ user_id: string; email: string; role: TeamMember["role"] }[]>(
    client,
    "list_team_members",
    { p_team: team.id },
  );
  const members = rows.map(({ user_id, email, role }) => ({ userId: user_id, email, role }));
  const owner = members.find(({ role }) => role === "owner");
  return { id: team.id, name: team.name, ownerId: owner?.userId ?? "", members };
}

export async function createTeam(client: SupabaseClient, name: string): Promise<void> {
  await call(client, "create_team", { p_name: name });
}

/** Токен для ссылки /invite/<токен>. База хранит только его хеш, второй раз он не покажется. */
export function createInvite(client: SupabaseClient, teamId: string): Promise<string> {
  return call(client, "create_invite", { p_team: teamId });
}

/** Что показать до согласия вступить. null: такого приглашения нет. */
export async function getInvite(client: SupabaseClient, token: string): Promise<Invite | null> {
  const [row] = await call<{ team_name: string; state: Invite["state"] }[]>(client, "get_invite", {
    p_token: token,
  });
  return row ? { teamName: row.team_name, state: row.state } : null;
}

export async function acceptInvite(client: SupabaseClient, token: string): Promise<void> {
  await call(client, "accept_invite", { p_token: token });
}

export async function leaveTeam(client: SupabaseClient, teamId: string): Promise<void> {
  const { data } = await client.auth.getSession();
  if (!data.session) throw new Error("not_allowed");
  await removeMember(client, teamId, data.session.user.id);
}

export async function removeMember(client: SupabaseClient, teamId: string, userId: string): Promise<void> {
  await call(client, "remove_member", { p_team: teamId, p_user: userId });
}

export async function transferOwnership(client: SupabaseClient, teamId: string, userId: string): Promise<void> {
  await call(client, "transfer_ownership", { p_team: teamId, p_user: userId });
}

async function call<T>(client: SupabaseClient, name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await client.rpc(name, args);
  if (error) throw error;
  return data as T;
}

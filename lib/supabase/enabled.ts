/** Заданы ли ключи Supabase. Без них сайт работает как у гостя, а вход и команда скрыты. */
export const isSupabaseEnabled = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);

import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireActiveProfile } from "@/services/authorization";

export type NotificationRow = {
  id: string;
  recipient_profile_id: string;
  module: string;
  event_type: string;
  title: string;
  body: string | null;
  entity_type: string | null;
  entity_id: string | null;
  href: string | null;
  severity: "info" | "notice" | "warning" | "critical";
  read_at: string | null;
  created_at: string;
};

export type NotificationListResult =
  | { ok: true; rows: NotificationRow[]; unreadCount: number }
  | { ok: false; error: string; rows: NotificationRow[]; unreadCount: null };

/**
 * Queries live `public.notifications` rows for the current authenticated user (DEF-014).
 * Surfaces database errors explicitly rather than silently returning `0`.
 */
export async function getMyNotifications(limit = 50): Promise<NotificationListResult> {
  const principal = await requireActiveProfile();
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("notifications")
    .select(
      "id, recipient_profile_id, module, event_type, title, body, entity_type, entity_id, href, severity, read_at, created_at",
    )
    .eq("recipient_profile_id", principal.user.id)
    .order("created_at", { ascending: false })
    .limit(limit)
    .returns<NotificationRow[]>();

  if (error) {
    return {
      ok: false,
      error: "Unable to load notifications from the database right now.",
      rows: [],
      unreadCount: null,
    };
  }

  const rows = data ?? [];
  const unreadCount = rows.filter((r) => r.read_at === null).length;
  return { ok: true, rows, unreadCount };
}

export async function getUnreadNotificationCount(): Promise<{ count: number | null; error: string | null }> {
  try {
    const principal = await requireActiveProfile();
    const supabase = await createSupabaseServerClient();
    const { count, error } = await supabase
      .from("notifications")
      .select("id", { head: true, count: "exact" })
      .eq("recipient_profile_id", principal.user.id)
      .is("read_at", null);

    if (error) return { count: null, error: error.message };
    return { count: count ?? 0, error: null };
  } catch (err) {
    return { count: null, error: err instanceof Error ? err.message : "Database unavailable" };
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const principal = await requireActiveProfile();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", notificationId)
    .eq("recipient_profile_id", principal.user.id);
  if (error) throw new Error(error.message);
}

export async function markAllNotificationsRead(): Promise<void> {
  const principal = await requireActiveProfile();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_profile_id", principal.user.id)
    .is("read_at", null);
  if (error) throw new Error(error.message);
}

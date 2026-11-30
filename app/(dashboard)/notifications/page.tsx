import type { Metadata } from "next";
import Link from "next/link";
import { LuBell, LuCheckCheck, LuExternalLink } from "react-icons/lu";

import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/app/(dashboard)/notifications/actions";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatRelative } from "@/lib/formatting";
import { getMyNotifications } from "@/services/notifications/notifications";

export const metadata: Metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

const SEVERITY_TONE = {
  info: "info",
  notice: "brand",
  warning: "warning",
  critical: "danger",
} as const;

export default async function NotificationsPage() {
  const result = await getMyNotifications(50);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Notifications"
        description="Live operational, procurement, quality, and governance notifications scoped to your account."
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Notifications" }]}
        actions={
          result.ok && result.unreadCount > 0 ? (
            <form action={markAllNotificationsReadAction}>
              <Button type="submit" variant="secondary" size="sm">
                <LuCheckCheck className="mr-1.5 size-4" aria-hidden />
                Mark all read ({result.unreadCount})
              </Button>
            </form>
          ) : undefined
        }
      />

      {!result.ok ? (
        <Alert tone="danger" title="Notifications unavailable">
          {result.error} Please retry shortly or check database connectivity.
        </Alert>
      ) : result.rows.length === 0 ? (
        <EmptyState
          icon={LuBell}
          title="No notifications yet"
          description="Approval requests, quality alerts, and operational notices assigned to you will appear here."
        />
      ) : (
        <div className="space-y-2.5">
          {result.rows.map((item) => {
            const isUnread = item.read_at === null;
            return (
              <Card
                key={item.id}
                className={isUnread ? "border-brand-300 bg-brand-50/40" : undefined}
              >
                <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={SEVERITY_TONE[item.severity]} dot>
                        {item.severity}
                      </Badge>
                      <span className="text-[0.6875rem] uppercase tracking-wider text-ink-subtle">
                        {item.module}
                      </span>
                      <span className="text-[0.6875rem] text-ink-subtle">
                        · {formatRelative(item.created_at)}
                      </span>
                      {isUnread && <Badge tone="brand">Unread</Badge>}
                    </div>
                    <p className="text-sm font-semibold text-ink">{item.title}</p>
                    {item.body && <p className="text-xs text-ink-muted">{item.body}</p>}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {item.href && item.href.startsWith("/") && (
                      <Link
                        href={item.href}
                        className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-sunken"
                      >
                        Open
                        <LuExternalLink className="size-3.5" aria-hidden />
                      </Link>
                    )}
                    {isUnread && (
                      <form action={markNotificationReadAction}>
                        <input type="hidden" name="notificationId" value={item.id} />
                        <Button type="submit" variant="ghost" size="sm">
                          Mark read
                        </Button>
                      </form>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

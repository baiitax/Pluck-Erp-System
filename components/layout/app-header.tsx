import Link from "next/link";
import { LuBell as Bell, LuCircleHelp as CircleHelp } from "react-icons/lu";

import { GlobalSearch } from "@/components/layout/global-search";
import { MobileNav } from "@/components/layout/mobile-nav";
import { PortalSwitcher } from "@/components/layout/portal-switcher";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { UserMenu } from "@/components/layout/user-menu";
import type { NavGroup } from "@/config/navigation.config";

export function AppHeader({
  groups,
  displayName,
  email,
  roles,
  signOutAction,
  environment,
  canManagement,
  canOperations,
  unreadNotifications,
}: {
  groups: NavGroup[];
  displayName: string;
  email: string;
  roles: string[];
  signOutAction: () => Promise<void>;
  environment: string;
  canManagement: boolean;
  canOperations: boolean;
  unreadNotifications: number | null;
}) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-surface/95 px-3 backdrop-blur sm:px-4">
      <MobileNav groups={groups} />

      <PortalSwitcher canManagement={canManagement} canOperations={canOperations} />

      {/* Wave 1D (DEF-016): Live RLS-respecting Cmd/Ctrl+K global search */}
      <div className="hidden min-w-0 flex-1 sm:block">
        <GlobalSearch />
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        <span className="hidden rounded-md border border-border bg-surface-muted px-2 py-1 text-[0.6875rem] font-medium uppercase tracking-wide text-ink-muted lg:inline">
          {environment}
        </span>

        <ThemeToggle />

        {/* Wave 1D (DEF-014): Live notifications link with real unread counter */}
        <Link
          href="/notifications"
          aria-label={
            unreadNotifications === null
              ? "Notifications (live count unavailable)"
              : `Notifications (${unreadNotifications} unread)`
          }
          title={
            unreadNotifications === null
              ? "Notifications (count temporarily unavailable)"
              : `Notifications (${unreadNotifications} unread)`
          }
          className="relative rounded-md p-2 text-ink-subtle transition-colors hover:bg-surface-sunken hover:text-ink"
        >
          <Bell className="size-4.5" aria-hidden />
          {unreadNotifications !== null && unreadNotifications > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex min-w-4 items-center justify-center rounded-full bg-danger-600 px-1 text-[0.625rem] font-semibold text-white">
              {unreadNotifications > 99 ? "99+" : unreadNotifications}
            </span>
          )}
        </Link>

        <Link
          href="/settings"
          aria-label="Help and system information"
          className="hidden rounded-md p-2 text-ink-subtle transition-colors hover:bg-surface-sunken hover:text-ink sm:block"
        >
          <CircleHelp className="size-4.5" aria-hidden />
        </Link>
        <UserMenu displayName={displayName} email={email} roles={roles} signOutAction={signOutAction} />
      </div>
    </header>
  );
}

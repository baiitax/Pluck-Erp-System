"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LuBriefcase, LuFactory } from "react-icons/lu";

import { cn } from "@/lib/utils";

export function PortalSwitcher({
  canManagement,
  canOperations,
}: {
  canManagement: boolean;
  canOperations: boolean;
}) {
  const pathname = usePathname();
  const inOps = pathname.startsWith("/operations");
  const inMgmt = pathname.startsWith("/management");

  if (!canManagement && !canOperations) return null;

  // Single-portal roles see a clear non-switchable portal indicator
  if (canManagement && !canOperations) {
    return (
      <Link
        href="/management"
        className="hidden items-center gap-1.5 rounded-md border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700 md:inline-flex"
      >
        <LuBriefcase className="size-3.5" aria-hidden />
        Management
      </Link>
    );
  }

  if (canOperations && !canManagement) {
    return (
      <Link
        href="/operations"
        className="hidden items-center gap-1.5 rounded-md border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700 md:inline-flex"
      >
        <LuFactory className="size-3.5" aria-hidden />
        Operations
      </Link>
    );
  }

  // Dual-portal authorized roles get an instant segmented switcher
  return (
    <nav
      aria-label="Portal switcher"
      className="hidden items-center rounded-lg border border-border bg-surface-muted p-0.5 text-xs md:inline-flex"
    >
      <Link
        href="/management"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors",
          inMgmt
            ? "bg-brand-700 text-white shadow-xs"
            : "text-ink-muted hover:text-ink",
        )}
      >
        <LuBriefcase className="size-3.5" aria-hidden />
        Management
      </Link>
      <Link
        href="/operations"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors",
          inOps
            ? "bg-brand-700 text-white shadow-xs"
            : "text-ink-muted hover:text-ink",
        )}
      >
        <LuFactory className="size-3.5" aria-hidden />
        Operations
      </Link>
    </nav>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LuCornerDownLeft, LuSearch, LuX } from "react-icons/lu";

type SearchHit = {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  href: string;
};

/**
 * Interactive Cmd/Ctrl+K Global Search command modal (Wave 1D / DEF-016).
 * Queries `/api/search` which enforces active principal + module permissions + PostgreSQL RLS.
 */
export function GlobalSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const closeModal = useCallback(() => {
    setOpen(false);
    setQuery("");
    setHits([]);
    setLoading(false);
    setError(null);
  }, []);

  const openModal = useCallback(() => {
    setOpen(true);
    setTimeout(() => inputRef.current?.focus(), 20);
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((prev) => {
          if (prev) {
            setQuery("");
            setHits([]);
            setLoading(false);
            setError(null);
            return false;
          }
          setTimeout(() => inputRef.current?.focus(), 20);
          return true;
        });
      } else if (event.key === "Escape") {
        closeModal();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeModal]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!open || trimmed.length < 2) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          setError("Search is currently unavailable.");
          setHits([]);
          return;
        }
        const payload = (await res.json()) as { results?: SearchHit[] };
        setHits(payload.results ?? []);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setError("Could not complete search request.");
        }
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  function handleQueryChange(next: string) {
    setQuery(next);
    if (next.trim().length < 2) {
      setHits([]);
      setLoading(false);
      setError(null);
    }
  }

  function selectHit(href: string) {
    closeModal();
    router.push(href);
  }

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        className="flex h-9 w-full max-w-md items-center justify-between gap-2 rounded-lg border border-border bg-surface-muted px-3 text-sm text-ink-muted transition-colors hover:border-border-strong hover:text-ink"
        aria-label="Open global search (Ctrl+K or Cmd+K)"
      >
        <span className="flex items-center gap-2 truncate">
          <LuSearch className="size-4 shrink-0" aria-hidden />
          <span className="truncate">Search modules, staff, products, POs...</span>
        </span>
        <kbd className="hidden rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[0.6875rem] text-ink-subtle sm:inline">
          Ctrl K
        </kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-4 pt-16 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Global search"
          onClick={closeModal}
        >
          <div
            className="w-full max-w-xl overflow-hidden rounded-xl border border-border bg-surface shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-border px-3.5 py-2.5">
              <LuSearch className="size-4 shrink-0 text-ink-subtle" aria-hidden />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => handleQueryChange(e.target.value)}
                placeholder="Type at least 2 characters to search authorized ERP records..."
                className="w-full bg-transparent text-sm text-ink placeholder:text-ink-subtle focus:outline-none"
              />
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close search"
                className="rounded p-1 text-ink-subtle hover:bg-surface-sunken hover:text-ink"
              >
                <LuX className="size-4" aria-hidden />
              </button>
            </div>

            <div className="max-h-96 overflow-y-auto p-2">
              {query.trim().length < 2 ? (
                <p className="px-3 py-6 text-center text-xs text-ink-subtle">
                  Search respects your exact role permissions and database Row Level Security.
                </p>
              ) : loading ? (
                <p className="px-3 py-6 text-center text-xs text-ink-muted">Searching authorized records...</p>
              ) : error ? (
                <p className="px-3 py-6 text-center text-xs text-danger-600">{error}</p>
              ) : hits.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-ink-subtle">
                  No authorized results matching &ldquo;{query.trim()}&rdquo;.
                </p>
              ) : (
                <ul className="space-y-1">
                  {hits.map((hit) => (
                    <li key={hit.id}>
                      <button
                        type="button"
                        onClick={() => selectHit(hit.href)}
                        className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-surface-sunken"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-ink">{hit.title}</p>
                          <p className="truncate text-xs text-ink-subtle">
                            {hit.category} · {hit.subtitle}
                          </p>
                        </div>
                        <LuCornerDownLeft className="size-3.5 shrink-0 text-ink-subtle" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

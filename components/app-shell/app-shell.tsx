"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { isActiveRoute, NAV_ITEMS, type NavItem } from "./nav";
import { useWorkspace } from "@/components/workspace/workspace-provider";
import { getWorkspaceStats } from "@/lib/domain/queries";
import { Button } from "@/components/ui/button";
import { AskIcon, CloseIcon, MenuIcon } from "@/components/ui/icons";
import { Wordmark } from "@/components/ui/logo";
import { ThemeQuickToggle } from "@/components/theme/theme-toggle";
import { cn } from "@/lib/utils/cn";

/**
 * Responsive application shell.
 *
 * Desktop is a persistent sidebar beside the workspace. Below `lg` the
 * sidebar becomes a modal drawer with a focus trap, and a top bar carries the
 * menu trigger.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { workspace, durable, persistenceError, dismissPersistenceError } =
    useWorkspace();

  // The drawer records which route it was opened on, so any navigation —
  // including browser back/forward — closes it by derivation rather than by
  // a setState in an effect.
  const [drawer, setDrawer] = useState({ open: false, at: pathname });
  const drawerOpen = drawer.open && drawer.at === pathname;
  const openDrawer = () => setDrawer({ open: true, at: pathname });
  const closeDrawer = () => setDrawer({ open: false, at: pathname });

  const stats = getWorkspaceStats(workspace);
  const counts = {
    needsAttention: stats.needsAttention,
    unanalyzed: stats.unanalyzed,
  };

  return (
    <div className="min-h-dvh bg-canvas">
      <a href="#main" className="sr-only-focusable">
        Skip to main content
      </a>

      <MobileTopBar onOpenMenu={openDrawer} />

      <div className="lg:flex">
        <DesktopSidebar pathname={pathname} counts={counts} />

        <MobileDrawer
          open={drawerOpen}
          onClose={closeDrawer}
          pathname={pathname}
          counts={counts}
        />

        <main
          id="main"
          tabIndex={-1}
          className="min-w-0 flex-1 px-4 pt-4 pb-24 sm:px-6 lg:px-10 lg:pt-6"
        >
          <div className="mx-auto w-full max-w-4xl space-y-6">
            <AskMorrowBar />

            {!durable ? (
              <p
                role="status"
                className="rounded-md border border-warn/40 bg-warn-wash/60 px-4 py-3 text-sm text-ink-soft"
              >
                This browser will not let Morrow store data, so your workspace
                lives in memory only and will be lost when you close this tab.
              </p>
            ) : null}

            {persistenceError ? (
              <div
                role="alert"
                className="flex flex-col gap-3 rounded-md border border-danger/40 bg-danger-wash/60 px-4 py-3 text-sm text-ink-soft sm:flex-row sm:items-center sm:justify-between"
              >
                <span>{persistenceError}</span>
                <Button size="sm" variant="ghost" onClick={dismissPersistenceError}>
                  Dismiss
                </Button>
              </div>
            ) : null}

            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

/**
 * A persistent, one-tap entry point into Ask Morrow from every workspace
 * page except Ask Morrow itself — the AI is meant to feel like a standing
 * capability of the product, not something buried behind one nav item.
 */
function AskMorrowBar() {
  const pathname = usePathname();
  if (pathname.startsWith("/ask")) return null;

  return (
    <Link
      href="/ask"
      className="flex min-h-11 items-center gap-2.5 rounded-lg border border-line bg-surface px-4 text-sm text-ink-muted transition-colors hover:border-line-strong hover:text-ink-soft"
    >
      <span className="size-2 shrink-0 animate-pulse-soft rounded-full bg-accent" />
      <span className="min-w-0 flex-1 truncate">
        Ask Morrow about anything you&rsquo;ve been sent&hellip;
      </span>
      <AskIcon className="size-4 shrink-0" />
    </Link>
  );
}

/* -------------------------------------------------------------------------
   Navigation surfaces
   ------------------------------------------------------------------------- */

type Counts = { needsAttention: number; unanalyzed: number };

function NavList({
  pathname,
  counts,
  onNavigate,
}: {
  pathname: string;
  counts: Counts;
  onNavigate?: () => void;
}) {
  return (
    <ul className="space-y-0.5">
      {NAV_ITEMS.map((item) => (
        <li key={item.href}>
          <NavLink
            item={item}
            active={isActiveRoute(pathname, item.href)}
            count={item.badge ? counts[item.badge] : 0}
            onNavigate={onNavigate}
          />
        </li>
      ))}
    </ul>
  );
}

function NavLink({
  item,
  active,
  count,
  onNavigate,
}: {
  item: NavItem;
  active: boolean;
  count: number;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;

  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      // aria-current is what tells a screen reader which page you are on;
      // the colour change alone would not.
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm transition-colors",
        active
          ? "bg-ink font-semibold text-ink-inverse"
          : "text-ink-muted hover:bg-elevated hover:text-ink-soft",
      )}
    >
      <Icon
        className={cn(
          "size-[18px] shrink-0",
          active ? "text-ink-inverse" : "text-ink-muted",
        )}
      />
      <span className="flex-1">{item.label}</span>
      {count > 0 ? (
        <span
          className={cn(
            "min-w-5 rounded-md px-1.5 py-0.5 text-center font-mono text-[10.5px] font-bold tabular-nums",
            active
              ? "bg-white/15 text-ink-inverse"
              : item.badge === "needsAttention"
                ? "bg-danger-wash text-danger"
                : "bg-accent-wash text-accent-soft",
          )}
        >
          {count}
          <span className="sr-only">
            {item.badge === "needsAttention"
              ? " items need attention"
              : " sources not analyzed"}
          </span>
        </span>
      ) : null}
    </Link>
  );
}

function DesktopSidebar({
  pathname,
  counts,
}: {
  pathname: string;
  counts: Counts;
}) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-surface px-3 py-6 lg:flex">
      <Link
        href="/today"
        className="mb-8 flex items-center rounded-md px-3 py-1"
        aria-label="Morrow — go to Today"
      >
        <Wordmark />
      </Link>

      <nav aria-label="Primary" className="flex-1">
        <NavList pathname={pathname} counts={counts} />
      </nav>

      <AskMorrowPromo />

      <div className="mt-3 border-t border-line pt-3">
        <ThemeQuickToggle />
      </div>
    </aside>
  );
}

/**
 * The standing entry point into Ask Morrow.
 *
 * Rendered in both navigation surfaces from one definition, so the drawer on
 * a phone offers the same route into the AI that the desktop sidebar does —
 * it is a core capability of the product, not a desktop-only affordance.
 *
 * `onNavigate` is what lets the drawer close itself on the way out; the
 * sidebar passes nothing, because it never needs dismissing.
 */
function AskMorrowPromo({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="mt-4 rounded-xl bg-panel p-4 text-panel-ink">
      <div className="flex items-center gap-2 font-mono text-[10px] font-bold tracking-widest text-panel-ink/65 uppercase">
        <span className="size-2.5 rounded-[3px] bg-accent" />
        Morrow AI
      </div>
      <p className="mt-2.5 text-[13px] leading-snug font-medium">
        Ask across everything you&rsquo;ve given Morrow to read.
      </p>
      <Link
        href="/ask"
        onClick={onNavigate}
        className="mt-3 flex min-h-9 w-full items-center justify-center rounded-lg bg-accent text-[12.5px] font-bold text-white transition-colors hover:bg-accent-active"
      >
        Open Ask Morrow
      </Link>
    </div>
  );
}

function MobileTopBar({ onOpenMenu }: { onOpenMenu: () => void }) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface/95 px-4 backdrop-blur lg:hidden">
      <Link href="/today" className="flex items-center" aria-label="Morrow — go to Today">
        <Wordmark />
      </Link>
      <div className="flex items-center gap-1">
        <ThemeQuickToggle />
        <button
          type="button"
          onClick={onOpenMenu}
          className="flex size-11 items-center justify-center rounded-md text-ink-soft hover:bg-elevated"
        >
          <MenuIcon />
          <span className="sr-only">Open navigation menu</span>
        </button>
      </div>
    </header>
  );
}

/**
 * Modal navigation drawer.
 *
 * Implements the dialog pattern by hand rather than adding a UI library:
 * Escape closes, focus moves in on open and back to the trigger on close, and
 * Tab is trapped inside while it is open.
 */
function MobileDrawer({
  open,
  onClose,
  pathname,
  counts,
}: {
  open: boolean;
  onClose: () => void;
  pathname: string;
  counts: Counts;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const restoreFocusTo = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    restoreFocusTo.current = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();

    // Stops the page behind the drawer scrolling under the overlay.
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== "Tab") return;

      const focusables = panelRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (!focusables || focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      restoreFocusTo.current?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 lg:hidden">
      <button
        type="button"
        onClick={onClose}
        className="absolute inset-0 bg-canvas/80"
        // The panel already exposes a labelled Close button; this backdrop is
        // a pointer convenience and would be redundant noise in the tab order.
        tabIndex={-1}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Navigation"
        className="animate-rise absolute inset-y-0 left-0 flex w-[min(17rem,85vw)] flex-col border-r border-line bg-surface px-3 py-4 shadow-lg"
      >
        <div className="mb-6 flex items-center justify-between px-2">
          <Wordmark />
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="flex size-11 items-center justify-center rounded-md text-ink-soft hover:bg-elevated"
          >
            <CloseIcon />
            <span className="sr-only">Close navigation menu</span>
          </button>
        </div>

        <nav aria-label="Primary" className="flex-1 overflow-y-auto">
          <NavList pathname={pathname} counts={counts} onNavigate={onClose} />
        </nav>

        {/* Same card the desktop sidebar carries, and the last thing in the
            focus trap's tab order — the trap picks it up automatically, since
            it queries for links rather than a fixed list. */}
        <AskMorrowPromo onNavigate={onClose} />
      </div>
    </div>
  );
}


import { ClientOnly, Link, createFileRoute } from "@tanstack/react-router";
import {
  ChartNoAxesCombined,
  ChessKnight,
  LogIn,
  Search,
  Users,
  UserRound,
} from "lucide-react";
import { Suspense, lazy, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";

import type { TrainerMode } from "@/components/trainer/Trainer";
import { AuthModal } from "@/components/auth/AuthModal";
import { supabase } from "@/lib/supabaseClient";

// The board and Stockfish worker only exist in the browser.
const Trainer = lazy(() => import("@/components/trainer/Trainer"));

const TITLE = "Coach64 — Chess Tactics Trainer with a Stockfish Coach";
const DESCRIPTION =
  "Learn with a Stockfish 19 coach that hints, warns and explains in plain English, then test yourself in a rated match with a full post-game review.";

export const Route = createFileRoute("/")({
  validateSearch: (
    search: Record<string, unknown>
  ): { mode?: "test" | "analysis" | "stats" } => {
    const mode = search["mode"];
    if (mode === "lab") return { mode: "analysis" };
    return mode === "test" || mode === "analysis" || mode === "stats"
      ? { mode }
      : {};
  },
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function BoardPlaceholder() {
  return (
    <div
      className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_24rem]"
      aria-busy="true"
    >
      <div className="ml-12 aspect-square animate-pulse rounded-2xl bg-secondary" />
      <div className="space-y-4">
        <div className="card-surface h-40 animate-pulse" />
        <div className="card-surface h-56 animate-pulse" />
      </div>
    </div>
  );
}

function Index() {
  const search = Route.useSearch();
  const mode: TrainerMode = search.mode ?? "play";

  const [user, setUser] = useState<User | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        console.error("Could not load Supabase session:", error.message);
        return;
      }

      if (mounted) {
        setUser(data.session?.user ?? null);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const username =
    user?.user_metadata?.username ??
    user?.email?.split("@")[0] ??
    "Profile";

  const navLinkClass = (active: boolean) =>
    `inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-2 text-[13px] font-semibold transition-colors sm:px-4 sm:text-sm focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden ${
      active
        ? "bg-brand text-primary-foreground shadow-glow"
        : "text-muted-foreground hover:bg-secondary hover:text-foreground"
    }`;

  return (
    <div className="mx-auto min-h-screen max-w-6xl px-4 pt-5 pb-12 sm:px-6">
      <header className="mb-5 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex items-center gap-3">
          <span className="bg-brand grid size-11 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow-glow">
            <ChessKnight className="size-6" />
          </span>

          <div className="min-w-0">
            <p className="text-xl leading-tight font-extrabold tracking-tight">
              Coach64
            </p>
            <h1 className="truncate text-xs font-medium text-muted-foreground">
              Chess improvement &amp; tactical trainer
            </h1>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center xl:justify-end">
          <nav aria-label="Main navigation" className="min-w-0">
            <ul className="flex max-w-full gap-1 overflow-x-auto rounded-full border border-border bg-card p-1 shadow-card">
              <li>
                <Link
                  to="/"
                  search={{}}
                  aria-current={mode === "play" ? "page" : undefined}
                  className={navLinkClass(mode === "play")}
                >
                  <ChessKnight className="size-4" />
                  Play
                </Link>
              </li>

              <li>
                <Link
                  to="/"
                  search={{ mode: "analysis" }}
                  aria-current={mode === "analysis" ? "page" : undefined}
                  className={navLinkClass(mode === "analysis")}
                >
                  <Search className="size-4" />
                  Analysis
                </Link>
              </li>

              <li>
                <button
                  type="button"
                  onClick={() => setNotice("The Leaderboard page is coming soon.")}
                  className={navLinkClass(false)}
                >
                  <ChartNoAxesCombined className="size-4" />
                  Leaderboard
                </button>
              </li>

              <li>
                <button
                  type="button"
                  onClick={() => setNotice("The Social page is coming soon.")}
                  className={navLinkClass(false)}
                >
                  <Users className="size-4" />
                  Social
                </button>
              </li>
            </ul>
          </nav>

          <button
            type="button"
            onClick={() => setAuthOpen(true)}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-border bg-card px-4 py-2.5 text-sm font-bold shadow-card transition-colors hover:border-primary hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden"
          >
            {user ? (
              <>
                <UserRound className="size-4 text-primary" />
                <span className="max-w-32 truncate">{username}</span>
              </>
            ) : (
              <>
                <LogIn className="size-4 text-primary" />
                Profile / Sign In
              </>
            )}
          </button>
        </div>
      </header>

      {notice && (
        <div
          role="status"
          className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground shadow-card"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="shrink-0 font-bold text-primary hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <main>
        <ClientOnly fallback={<BoardPlaceholder />}>
          <Suspense fallback={<BoardPlaceholder />}>
            <Trainer mode={mode} />
          </Suspense>
        </ClientOnly>
      </main>

      <AuthModal
        open={authOpen}
        onOpenChange={setAuthOpen}
        user={user}
      />
    </div>
  );
}

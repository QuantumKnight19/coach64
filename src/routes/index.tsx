
import { ClientOnly, Link, createFileRoute } from "@tanstack/react-router";
import {
  ChartNoAxesCombined,
  ChessKnight,
  FlaskConical,
  LogIn,
  Search,
  Swords,
  Users,
  UserRound,
  MessageCircle,
  DoorOpen,
  Brain,
} from "lucide-react";
import { Suspense, lazy, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";

import type { TrainerMode } from "@/components/trainer/Trainer";
import { AuthModal } from "@/components/auth/AuthModal";
import { supabase } from "@/lib/supabaseClient";

const Trainer = lazy(() => import("@/components/trainer/Trainer"));

const TITLE = "Coach64 — Chess Tactics Trainer with a Stockfish Coach";
const DESCRIPTION =
  "Learn with a Stockfish 19 coach that hints, warns and explains in plain English, then test yourself in a match.";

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

      if (mounted) setUser(data.session?.user ?? null);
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
    `inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold transition-colors sm:px-3.5 sm:text-sm focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden ${
      active
        ? "bg-brand text-primary-foreground shadow-glow"
        : "text-muted-foreground hover:bg-secondary hover:text-foreground"
    }`;

  const showComingSoon = (feature: string) => {
    setNotice(`${feature} is coming in Batch 2.`);
  };

  return (
    <div className="mx-auto min-h-screen max-w-7xl px-4 pt-5 pb-12 sm:px-6">
      <header className="mb-6 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <Link to="/" search={{}} className="flex min-w-0 items-center gap-3">
            <span className="bg-brand grid size-11 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow-glow">
              <ChessKnight className="size-6" />
            </span>

            <span className="min-w-0">
              <span className="block text-xl leading-tight font-extrabold tracking-tight">
                Coach64
              </span>
              <span className="block truncate text-xs font-medium text-muted-foreground">
                Chess improvement &amp; tactical trainer
              </span>
            </span>
          </Link>

          {user ? (
            <Link
              to="/profile"
              className="inline-flex max-w-44 shrink-0 items-center gap-2 rounded-full border border-border bg-card px-3 py-2.5 text-sm font-bold shadow-card transition-colors hover:border-primary hover:bg-secondary"
            >
              <UserRound className="size-4 shrink-0 text-primary" />
              <span className="truncate">{username}</span>
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              className="inline-flex shrink-0 items-center gap-2 rounded-full border border-border bg-card px-3 py-2.5 text-sm font-bold shadow-card transition-colors hover:border-primary hover:bg-secondary"
            >
              <LogIn className="size-4 text-primary" />
              Profile
            </button>
          )}
        </div>

        <nav aria-label="Main navigation">
          <ul className="flex flex-wrap gap-1 rounded-2xl border border-border bg-card p-1.5 shadow-card">
            <li>
              <Link
                to="/"
                search={{}}
                aria-current={mode === "play" ? "page" : undefined}
                className={navLinkClass(mode === "play")}
              >
                <Brain className="size-4" />
                Coach
              </Link>
            </li>

            <li>
              <Link
                to="/"
                search={{ mode: "test" }}
                aria-current={mode === "test" ? "page" : undefined}
                className={navLinkClass(mode === "test")}
              >
                <Swords className="size-4" />
                Play
              </Link>
            </li>

            <li>
              <button
                type="button"
                onClick={() => showComingSoon("Lobby")}
                className={navLinkClass(false)}
              >
                <DoorOpen className="size-4" />
                Lobby
              </button>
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
              <Link
                to="/"
                search={{ mode: "stats" }}
                aria-current={mode === "stats" ? "page" : undefined}
                className={navLinkClass(mode === "stats")}
              >
                <ChartNoAxesCombined className="size-4" />
                Stats
              </Link>
            </li>

            <li>
              <button
                type="button"
                onClick={() => showComingSoon("Leaderboard")}
                className={navLinkClass(false)}
              >
                <ChartNoAxesCombined className="size-4" />
                Leaderboard
              </button>
            </li>

            <li>
              <button
                type="button"
                onClick={() => showComingSoon("Friends")}
                className={navLinkClass(false)}
              >
                <Users className="size-4" />
                Friends
              </button>
            </li>

            <li>
              <button
                type="button"
                onClick={() => showComingSoon("Chat")}
                className={navLinkClass(false)}
              >
                <MessageCircle className="size-4" />
                Chat
              </button>
            </li>
          </ul>
        </nav>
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

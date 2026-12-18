import { Link, useRouterState } from "@tanstack/react-router";
import {
  Brain,
  ChartNoAxesCombined,
  ChessKnight,
  DoorOpen,
  Lock,
  LogIn,
  MessageCircle,
  Search,
  Swords,
  Trophy,
  UserRound,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";

import { AuthModal } from "@/components/auth/AuthModal";
import { supabase } from "@/lib/supabaseClient";

export function SiteHeader() {
  const [user, setUser] = useState<User | null>(null);
  const [authOpen, setAuthOpen] = useState(false);

  const location = useRouterState({ select: (s) => s.location });
  const pathname = location.pathname;
  const mode = (location.search as { mode?: string } | undefined)?.mode ?? "play";

  // Lock engine/trainer tabs while on a live game route
  const inGameRoute = pathname.startsWith("/game/");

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

  const lockedClass =
    "inline-flex shrink-0 cursor-not-allowed items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold text-muted-foreground/50 sm:px-3.5 sm:text-sm";

  return (
    <>
      <header className="mx-auto mb-6 flex max-w-7xl flex-col gap-4 px-4 pt-5 sm:px-6">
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
              Sign in
            </button>
          )}
        </div>

        <nav aria-label="Main navigation">
          <ul className="flex flex-wrap gap-1 rounded-2xl border border-border bg-card p-1.5 shadow-card">
            <li>
              {inGameRoute ? (
                <span className={lockedClass} title="Disabled during a lobby match">
                  <Lock className="size-3.5" />
                  Coach
                </span>
              ) : (
                <Link
                  to="/"
                  search={{}}
                  className={navLinkClass(pathname === "/" && mode === "play")}
                >
                  <Brain className="size-4" />
                  Coach
                </Link>
              )}
            </li>

            <li>
              {inGameRoute ? (
                <span className={lockedClass} title="Disabled during a lobby match">
                  <Lock className="size-3.5" />
                  Play
                </span>
              ) : (
                <Link
                  to="/"
                  search={{ mode: "test" }}
                  className={navLinkClass(pathname === "/" && mode === "test")}
                >
                  <Swords className="size-4" />
                  Play
                </Link>
              )}
            </li>

            <li>
              <Link
                to="/lobby"
                className={navLinkClass(pathname.startsWith("/lobby"))}
              >
                <DoorOpen className="size-4" />
                Lobby
              </Link>
            </li>

            <li>
              {inGameRoute ? (
                <span className={lockedClass} title="Disabled during a lobby match">
                  <Lock className="size-3.5" />
                  Analysis
                </span>
              ) : (
                <Link
                  to="/"
                  search={{ mode: "analysis" }}
                  className={navLinkClass(pathname === "/" && mode === "analysis")}
                >
                  <Search className="size-4" />
                  Analysis
                </Link>
              )}
            </li>

            <li>
              <Link
                to="/"
                search={{ mode: "stats" }}
                className={navLinkClass(pathname === "/" && mode === "stats")}
              >
                <ChartNoAxesCombined className="size-4" />
                Stats
              </Link>
            </li>

            <li>
              <Link
                to="/leaderboard"
                className={navLinkClass(pathname.startsWith("/leaderboard"))}
              >
                <Trophy className="size-4" />
                Leaderboard
              </Link>
            </li>

            <li>
              <Link
                to="/friends"
                className={navLinkClass(pathname.startsWith("/friends"))}
              >
                <Users className="size-4" />
                Friends
              </Link>
            </li>

            <li>
              <Link
                to="/chat"
                className={navLinkClass(pathname.startsWith("/chat"))}
              >
                <MessageCircle className="size-4" />
                Chat
              </Link>
            </li>
          </ul>
        </nav>
      </header>

      <AuthModal open={authOpen} onOpenChange={setAuthOpen} user={user} />
    </>
  );
}

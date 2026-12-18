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
import { useCallback, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";

import { AuthModal } from "@/components/auth/AuthModal";
import { supabase } from "@/lib/supabaseClient";

export function SiteHeader() {
  const [user, setUser] = useState<User | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [activeGameId, setActiveGameId] = useState<string | null>(null);

  const location = useRouterState({ select: (s) => s.location });
  const pathname = location.pathname;
  const mode = (location.search as { mode?: string } | undefined)?.mode ?? "play";

  const checkActiveGame = useCallback(async (uid: string | null) => {
    if (!uid) {
      setActiveGameId(null);
      return;
    }

    const { data } = await supabase
      .from("games")
      .select("id")
      .eq("status", "active")
      .or(`white_id.eq.${uid},black_id.eq.${uid}`)
      .limit(1)
      .maybeSingle();

    setActiveGameId(data?.id ?? null);
  }, []);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        console.error("Could not load Supabase session:", error.message);
        return;
      }
      if (mounted) {
        const nextUser = data.session?.user ?? null;
        setUser(nextUser);
        void checkActiveGame(nextUser?.id ?? null);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      void checkActiveGame(nextUser?.id ?? null);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [checkActiveGame]);

  // Keep active game lock synced in real time
  useEffect(() => {
    if (!user?.id) return;

    const channel = supabase
      .channel(`header-active-game-${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "games" },
        () => void checkActiveGame(user.id),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user?.id, checkActiveGame]);

  const inGameRoute = pathname.startsWith("/game/");
  const isLocked = inGameRoute || Boolean(activeGameId);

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
    "inline-flex shrink-0 cursor-not-allowed items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold text-muted-foreground/45 sm:px-3.5 sm:text-sm";

  const navItems = [
    { label: "Coach", icon: Brain, to: "/", search: {}, active: pathname === "/" && mode === "play" },
    { label: "Play", icon: Swords, to: "/", search: { mode: "test" }, active: pathname === "/" && mode === "test" },
    { label: "Lobby", icon: DoorOpen, to: "/lobby", search: undefined, active: pathname.startsWith("/lobby") },
    { label: "Analysis", icon: Search, to: "/", search: { mode: "analysis" }, active: pathname === "/" && mode === "analysis" },
    { label: "Stats", icon: ChartNoAxesCombined, to: "/", search: { mode: "stats" }, active: pathname === "/" && mode === "stats" },
    { label: "Leaderboard", icon: Trophy, to: "/leaderboard", search: undefined, active: pathname.startsWith("/leaderboard") },
    { label: "Friends", icon: Users, to: "/friends", search: undefined, active: pathname.startsWith("/friends") },
    { label: "Chat", icon: MessageCircle, to: "/chat", search: undefined, active: pathname.startsWith("/chat") },
  ] as const;

  return (
    <>
      <header className="mx-auto mb-6 flex max-w-7xl flex-col gap-4 px-4 pt-5 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          {isLocked ? (
            <div className="flex min-w-0 items-center gap-3">
              <span className="bg-brand grid size-11 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow-glow">
                <ChessKnight className="size-6" />
              </span>
              <span className="min-w-0">
                <span className="block text-xl leading-tight font-extrabold tracking-tight">
                  Coach64
                </span>
                <span className="block truncate text-xs font-medium text-muted-foreground">
                  Navigation locked during active match
                </span>
              </span>
            </div>
          ) : (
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
          )}

          {isLocked && activeGameId && !inGameRoute ? (
            <Link
              to="/game/$gameId"
              params={{ gameId: activeGameId }}
              className="inline-flex shrink-0 items-center gap-2 rounded-full bg-rose-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-rose-700"
            >
              <Swords className="size-4" />
              Return to match
            </Link>
          ) : user ? (
            isLocked ? (
              <span className="inline-flex max-w-44 shrink-0 cursor-not-allowed items-center gap-2 rounded-full border border-border bg-card px-3 py-2.5 text-sm font-bold text-muted-foreground/60 shadow-card">
                <Lock className="size-4 shrink-0" />
                <span className="truncate">{username}</span>
              </span>
            ) : (
              <Link
                to="/profile"
                className="inline-flex max-w-44 shrink-0 items-center gap-2 rounded-full border border-border bg-card px-3 py-2.5 text-sm font-bold shadow-card transition-colors hover:border-primary hover:bg-secondary"
              >
                <UserRound className="size-4 shrink-0 text-primary" />
                <span className="truncate">{username}</span>
              </Link>
            )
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
            {navItems.map(({ label, icon: Icon, to, search, active }) => (
              <li key={label}>
                {isLocked ? (
                  <span
                    className={lockedClass}
                    title="Locked while you have an active multiplayer game"
                  >
                    <Lock className="size-3.5" />
                    {label}
                  </span>
                ) : (
                  <Link
                    to={to}
                    {...(search !== undefined ? { search } : {})}
                    className={navLinkClass(active)}
                  >
                    <Icon className="size-4" />
                    {label}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <AuthModal open={authOpen} onOpenChange={setAuthOpen} user={user} />
    </>
  );
}

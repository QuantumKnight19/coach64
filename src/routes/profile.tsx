import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LogOut, Swords, Trophy, UserRound } from "lucide-react";

import { supabase } from "@/lib/supabaseClient";

export const Route = createFileRoute("/profile")({
  component: ProfilePage,
});

interface GameRow {
  id: string;
  room_code: string;
  time_control: string;
  status: string;
  winner_id: string | null;
  white_id: string;
  black_id: string | null;
  created_at: string;
}

function ProfilePage() {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [username, setUsername] = useState<string>("Player");
  const [games, setGames] = useState<GameRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const { data: auth } = await supabase.auth.getUser();
      const user = auth.user;
      if (!user) {
        setLoading(false);
        return;
      }

      setUserId(user.id);
      const fallback = user.user_metadata?.username ?? user.email?.split("@")[0] ?? "Player";

      const [{ data: profile }, { data: recentGames }] = await Promise.all([
        supabase.from("profiles").select("username").eq("id", user.id).maybeSingle(),
        supabase
          .from("games")
          .select("id,room_code,time_control,status,winner_id,white_id,black_id,created_at")
          .or(`white_id.eq.${user.id},black_id.eq.${user.id}`)
          .order("created_at", { ascending: false })
          .limit(20),
      ]);

      setUsername(profile?.username ?? fallback);
      setGames((recentGames ?? []) as GameRow[]);
      setLoading(false);
    };

    void load();
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
    await navigate({ to: "/", search: {} });
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-10 text-sm text-muted-foreground">
        Loading profile...
      </main>
    );
  }

  if (!userId) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-10">
        <div className="card-surface p-8 text-center">
          <p className="font-bold">Sign in to view your profile.</p>
          <Link
            to="/"
            search={{}}
            className="mt-4 inline-flex rounded-lg bg-brand px-4 py-2 text-sm font-bold text-primary-foreground"
          >
            Back home
          </Link>
        </div>
      </main>
    );
  }

  const wins = games.filter((g) => g.winner_id === userId).length;
  const draws = games.filter((g) => g.status === "draw" || g.status === "drawn").length;
  const losses = games.filter(
    (g) => g.winner_id && g.winner_id !== userId,
  ).length;

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 pb-12 sm:px-6">
      <section className="card-surface flex flex-wrap items-center justify-between gap-4 p-6">
        <div className="flex items-center gap-4">
          <span className="grid size-14 place-items-center rounded-2xl bg-brand text-primary-foreground shadow-glow">
            <UserRound className="size-7" />
          </span>
          <div>
            <h1 className="text-2xl font-extrabold">{username}</h1>
            <p className="text-sm text-muted-foreground">
              {games.length} recent games · {wins}W / {losses}L / {draws}D
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-bold hover:bg-secondary"
        >
          <LogOut className="size-4" /> Sign out
        </button>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="card-surface p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Wins</p>
          <p className="mt-1 text-3xl font-extrabold text-emerald-600">{wins}</p>
        </div>
        <div className="card-surface p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Losses</p>
          <p className="mt-1 text-3xl font-extrabold text-rose-600">{losses}</p>
        </div>
        <div className="card-surface p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Draws</p>
          <p className="mt-1 text-3xl font-extrabold text-sky-600">{draws}</p>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            <Trophy className="size-5 text-primary" /> Recent games
          </h2>
          <Link to="/lobby" className="text-sm font-bold text-primary hover:underline">
            Play new game
          </Link>
        </div>

        {games.length === 0 ? (
          <div className="card-surface p-8 text-center text-sm text-muted-foreground">
            No multiplayer games yet. Head to the Lobby to start your first match!
          </div>
        ) : (
          games.map((g) => (
            <Link
              key={g.id}
              to="/game/$gameId"
              params={{ gameId: g.id }}
              className="card-surface flex items-center justify-between gap-3 p-4 transition-colors hover:border-primary"
            >
              <div className="flex items-center gap-3">
                <Swords className="size-4 text-primary" />
                <div>
                  <p className="font-bold">Room {g.room_code}</p>
                  <p className="text-xs text-muted-foreground">
                    {g.time_control} · {g.status}
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-muted-foreground">
                {new Date(g.created_at).toLocaleDateString()}
              </span>
            </Link>
          ))
        )}
      </section>
    </main>
  );
}

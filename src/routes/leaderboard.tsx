import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Search, Swords, Trophy, UserPlus } from "lucide-react";

import { supabase } from "@/lib/supabaseClient";

export const Route = createFileRoute("/leaderboard")({
  component: LeaderboardPage,
});

interface Player {
  id: string;
  username: string;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
}

function LeaderboardPage() {
  const navigate = useNavigate();
  const [players, setPlayers] = useState<Player[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = async () => {
    const [{ data: auth }, { data, error: loadError }] = await Promise.all([
      supabase.auth.getUser(),
      supabase
        .from("profiles")
        .select("id,username,rating,wins,losses,draws")
        .order("rating", { ascending: false })
        .limit(100),
    ]);

    setUserId(auth.user?.id ?? null);
    if (loadError) setError(loadError.message);
    else setPlayers((data ?? []) as Player[]);
  };

  useEffect(() => {
    void load();
  }, []);

  const sendRequest = async (player: Player) => {
    if (!userId) {
      setError("Sign in to add friends.");
      return;
    }

    setBusyId(player.id);
    setError(null);
    setNotice(null);

    const { error: requestError } = await supabase.from("friendships").insert({
      user_id: userId,
      friend_id: player.id,
      status: "pending",
    });

    if (requestError) setError(requestError.message);
    else setNotice(`Friend request sent to ${player.username}.`);

    setBusyId(null);
  };

  const challenge = async (player: Player) => {
    if (!userId) {
      setError("Sign in to challenge friends.");
      return;
    }

    setBusyId(player.id);
    setError(null);

    const code = Math.random().toString(36).slice(2, 8).toUpperCase();

    const { data, error: createError } = await supabase.rpc(
      "create_multiplayer_game",
      {
        p_room_code: code,
        p_time_control: "10+0",
        p_fen: "start",
        p_opponent: player.id,
      },
    );

    if (createError) {
      setError(createError.message);
      setBusyId(null);
      return;
    }

    const game = Array.isArray(data) ? data[0] : data;
    if (game?.id) {
      await navigate({
        to: "/game/$gameId",
        params: { gameId: game.id },
      });
    } else {
      setError("Could not create the challenge.");
    }

    setBusyId(null);
  };

  const filtered = players.filter((player) =>
    player.username.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <main className="mx-auto min-h-screen max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <header>
        <p className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
          Competitive
        </p>
        <h1 className="mt-1 flex items-center gap-3 text-3xl font-extrabold">
          <Trophy className="size-7 text-primary" />
          Leaderboard
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Find players, compare ratings, and send a challenge.
        </p>
      </header>

      <div className="relative">
        <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search players by username..."
          className="w-full rounded-xl border border-input bg-card py-3 pr-4 pl-10 text-sm outline-none focus:ring-2 focus:ring-ring"
        />
      </div>

      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {notice ? <p role="status" className="text-sm text-emerald-600">{notice}</p> : null}

      <section className="card-surface overflow-hidden">
        <div className="grid grid-cols-[2.5rem_minmax(0,1fr)_4rem_7rem] gap-3 border-b border-border px-4 py-3 text-[11px] font-bold tracking-wider text-muted-foreground uppercase sm:grid-cols-[3rem_minmax(0,1fr)_5rem_6rem_10rem]">
          <span>#</span>
          <span>Player</span>
          <span className="text-right">Rating</span>
          <span className="hidden text-right sm:block">W / L / D</span>
          <span className="text-right">Actions</span>
        </div>

        {filtered.map((player, index) => {
          const isSelf = player.id === userId;
          return (
            <article
              key={player.id}
              className="grid grid-cols-[2.5rem_minmax(0,1fr)_4rem_7rem] items-center gap-3 border-b border-border/70 px-4 py-3 last:border-0 sm:grid-cols-[3rem_minmax(0,1fr)_5rem_6rem_10rem]"
            >
              <span className="font-mono text-sm text-muted-foreground">
                {index + 1}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">
                  {player.username}{isSelf ? " (you)" : ""}
                </p>
                <p className="text-[11px] text-muted-foreground sm:hidden">
                  {player.wins}W · {player.losses}L · {player.draws}D
                </p>
              </div>
              <span className="text-right font-mono text-sm font-bold tabular-nums">
                {player.rating}
              </span>
              <span className="hidden text-right text-xs text-muted-foreground sm:block">
                {player.wins} / {player.losses} / {player.draws}
              </span>
              <div className="flex justify-end gap-1.5">
                {!isSelf && userId ? (
                  <>
                    <button
                      onClick={() => void sendRequest(player)}
                      disabled={busyId === player.id}
                      title="Send friend request"
                      aria-label={`Add ${player.username} as a friend`}
                      className="grid size-9 place-items-center rounded-lg border border-border hover:bg-secondary disabled:opacity-50"
                    >
                      <UserPlus className="size-4" />
                    </button>
                    <button
                      onClick={() => void challenge(player)}
                      disabled={busyId === player.id}
                      title="Challenge player"
                      aria-label={`Challenge ${player.username}`}
                      className="grid size-9 place-items-center rounded-lg bg-brand text-primary-foreground disabled:opacity-50"
                    >
                      <Swords className="size-4" />
                    </button>
                  </>
                ) : null}
              </div>
            </article>
          );
        })}

        {filtered.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">
            No players match that search.
          </p>
        ) : null}
      </section>
    </main>
  );
}

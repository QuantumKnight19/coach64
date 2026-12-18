import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Eye, Plus, Swords } from "lucide-react";

import { supabase } from "@/lib/supabaseClient";

export const Route = createFileRoute("/lobby")({
  component: LobbyPage,
});

interface LobbyRow {
  id: string;
  room_code: string;
  white_id: string;
  black_id: string | null;
  status: string;
  time_control: string;
  created_at: string;
}

function LobbyPage() {
  const navigate = useNavigate();
  const [games, setGames] = useState<LobbyRow[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [timeControl, setTimeControl] = useState("10+0");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const [{ data: auth }, { data, error: queryError }] = await Promise.all([
      supabase.auth.getUser(),
      supabase
        .from("games")
        .select("id,room_code,white_id,black_id,status,time_control,created_at")
        .in("status", ["waiting", "active"])
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

    setUserId(auth.user?.id ?? null);
    if (queryError) setError(queryError.message);
    else setGames((data ?? []) as LobbyRow[]);
  };

  useEffect(() => {
    void load();

    const channel = supabase
      .channel("lobby-games")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "games" },
        () => void load(),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  const createLobby = async () => {
    setLoading(true);
    setError(null);

    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) {
      setError("Sign in before creating a lobby.");
      setLoading(false);
      return;
    }

    const code = Math.random().toString(36).slice(2, 8).toUpperCase();

    const { data, error: createError } = await supabase.rpc(
      "create_multiplayer_game",
      {
        p_room_code: code,
        p_time_control: timeControl,
        p_fen: "start",
        p_opponent: null,
      },
    );

    if (createError) setError(createError.message);
    else {
      const row = Array.isArray(data) ? data[0] : data;
      if (row?.id) {
        await navigate({
          to: "/game/$gameId",
          params: { gameId: row.id },
        });
      } else {
        setError("The lobby was created, but no game ID was returned.");
      }
    }

    setLoading(false);
  };

  const joinLobby = async (gameId: string) => {
    setLoading(true);
    setError(null);

    const { error: joinError } = await supabase.rpc(
      "join_multiplayer_game",
      { p_game_id: gameId },
    );

    if (joinError) setError(joinError.message);
    else {
      await navigate({
        to: "/game/$gameId",
        params: { gameId },
      });
    }

    setLoading(false);
  };

  return (
    <main className="mx-auto min-h-screen max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <header>
        <p className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
          Coach64 Multiplayer
        </p>
        <h1 className="mt-1 text-3xl font-extrabold">Lobby</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Create a game, join an open seat, or watch a live match.
        </p>
      </header>

      <section className="card-surface flex flex-wrap items-end justify-between gap-4 p-5">
        <div>
          <label className="mb-2 block text-sm font-bold" htmlFor="time-control">
            Time control
          </label>
          <select
            id="time-control"
            value={timeControl}
            onChange={(event) => setTimeControl(event.target.value)}
            className="rounded-xl border border-input bg-background px-3 py-2 text-sm"
          >
            {["1+0", "3+0", "3+2", "5+0", "5+3", "10+0", "15+10"].map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </div>

        <button
          onClick={() => void createLobby()}
          disabled={loading || !userId}
          className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-bold text-primary-foreground disabled:opacity-50"
        >
          <Plus className="size-4" /> Create lobby
        </button>
      </section>

      {error ? (
        <p role="alert" className="rounded-xl border border-destructive/30 p-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-lg font-extrabold">Open games</h2>

        {games.length === 0 ? (
          <div className="card-surface p-8 text-center text-sm text-muted-foreground">
            No open games yet. Create the first lobby.
          </div>
        ) : (
          games.map((game) => {
            const ownGame = game.white_id === userId || game.black_id === userId;
            const waiting = game.status === "waiting";
            return (
              <article
                key={game.id}
                className="card-surface flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div>
                  <p className="font-bold">Room {game.room_code}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {game.time_control} · {waiting ? "Waiting for player" : "Live"}
                  </p>
                </div>

                {waiting && !ownGame ? (
                  <button
                    onClick={() => void joinLobby(game.id)}
                    disabled={loading || !userId}
                    className="inline-flex items-center gap-2 rounded-lg bg-brand px-3 py-2 text-sm font-bold text-primary-foreground disabled:opacity-50"
                  >
                    <Swords className="size-4" /> Join game
                  </button>
                ) : (
                  <Link
                    to="/game/$gameId"
                    params={{ gameId: game.id }}
                    className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-bold"
                  >
                    <Eye className="size-4" />
                    {ownGame ? "Return to game" : "Spectate"}
                  </Link>
                )}
              </article>
            );
          })
        )}
      </section>
    </main>
  );
}

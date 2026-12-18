import { createFileRoute, Link } from "@tanstack/react-router";
import { Chess } from "chess.js";
import { Chessboard } from "react-chessboard";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Clock, Eye, Flag, Handshake } from "lucide-react";

import { ChatPanel } from "@/components/social/ChatPanel";
import { supabase } from "@/lib/supabaseClient";

export const Route = createFileRoute("/game/$gameId")({
  component: MultiplayerGamePage,
});

interface GameRow {
  id: string;
  room_code: string;
  white_id: string;
  black_id: string | null;
  invited_id: string | null;
  fen: string;
  pgn: string;
  moves: Array<{ from: string; to: string; san: string; color: string }>;
  status: string;
  turn: string;
  winner_id: string | null;
  draw_offered_by: string | null;
  time_control: string;
  white_time_ms?: number | null;
  black_time_ms?: number | null;
  last_move_at?: string | null;
  created_at: string;
}

function parseTimeControl(tc: string): { initialMs: number; incrementMs: number } {
  const [minStr = "10", incStr = "0"] = tc.split("+");
  const minutes = Number(minStr) || 10;
  const increment = Number(incStr) || 0;
  return { initialMs: minutes * 60_000, incrementMs: increment * 1000 };
}

function formatClock(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSeconds = Math.floor(clamped / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  if (totalSeconds < 20) {
    const tenths = Math.floor((clamped % 1000) / 100);
    return `${mins}:${secs.toString().padStart(2, "0")}.${tenths}`;
  }
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function MultiplayerGamePage() {
  const { gameId } = Route.useParams();
  const [game, setGame] = useState<GameRow | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [usernames, setUsernames] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const timeoutSentRef = useRef(false);

  const loadProfiles = useCallback(async (ids: string[]) => {
    const unique = Array.from(new Set(ids.filter(Boolean)));
    if (unique.length === 0) return;
    const { data } = await supabase
      .from("profiles")
      .select("id, username")
      .in("id", unique);
    if (!data) return;
    setUsernames((prev) => {
      const next = { ...prev };
      for (const row of data) {
        if (row.username) next[row.id] = row.username;
      }
      return next;
    });
  }, []);

  const loadGame = useCallback(async () => {
    const [{ data: auth }, { data, error: loadError }] = await Promise.all([
      supabase.auth.getUser(),
      supabase.from("games").select("*").eq("id", gameId).single(),
    ]);

    setUserId(auth.user?.id ?? null);

    if (loadError) {
      setError(loadError.message);
      return;
    }

    const row = data as GameRow;
    setGame(row);
    void loadProfiles([row.white_id, row.black_id ?? ""]);
  }, [gameId, loadProfiles]);

  useEffect(() => {
    timeoutSentRef.current = false;
    void loadGame();

    const channel = supabase
      .channel(`game:${gameId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "games",
          filter: `id=eq.${gameId}`,
        },
        (payload) => {
          if (payload.new && Object.keys(payload.new).length > 0) {
            const nextRow = payload.new as GameRow;
            if (nextRow.status !== "active") {
              timeoutSentRef.current = false;
            }
            setGame(nextRow);
            void loadProfiles([nextRow.white_id, nextRow.black_id ?? ""]);
          }
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [gameId, loadGame, loadProfiles]);

  // Smooth 200ms tick for active game clocks
  useEffect(() => {
    if (game?.status !== "active") return;
    const timer = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(timer);
  }, [game?.status]);

  // Persist timeout in Supabase when a player's clock hits 0
  useEffect(() => {
    if (
      !game ||
      game.status !== "active" ||
      (game.moves?.length ?? 0) === 0 ||
      timeoutSentRef.current
    ) {
      return;
    }

    const { initialMs } = parseTimeControl(game.time_control);
    const baseWhiteMs = game.white_time_ms ?? initialMs;
    const baseBlackMs = game.black_time_ms ?? initialMs;
    const elapsedMs = game.last_move_at
      ? Math.max(0, now - new Date(game.last_move_at).getTime())
      : 0;

    const wMs =
      game.turn === "white" ? Math.max(0, baseWhiteMs - elapsedMs) : baseWhiteMs;
    const bMs =
      game.turn === "black" ? Math.max(0, baseBlackMs - elapsedMs) : baseBlackMs;

    if (wMs === 0 || bMs === 0) {
      timeoutSentRef.current = true;
      const winnerId = wMs === 0 ? game.black_id : game.white_id;
      void supabase
        .from("games")
        .update({
          status: "timeout",
          winner_id: winnerId,
          white_time_ms: wMs,
          black_time_ms: bMs,
        })
        .eq("id", game.id)
        .eq("status", "active");
    }
  }, [game, now]);

  const movePairs = useMemo(() => {
    const list = game?.moves ?? [];
    const pairs: Array<{ num: number; white?: string; black?: string }> = [];
    for (let i = 0; i < list.length; i += 2) {
      pairs.push({
        num: Math.floor(i / 2) + 1,
        white: list[i]?.san,
        black: list[i + 1]?.san,
      });
    }
    return pairs;
  }, [game?.moves]);

  if (!game) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-10">
        <p className="text-muted-foreground">Loading game…</p>
        {error ? <p role="alert">{error}</p> : null}
      </main>
    );
  }

  const { initialMs, incrementMs } = parseTimeControl(game.time_control);
  const baseWhiteMs = game.white_time_ms ?? initialMs;
  const baseBlackMs = game.black_time_ms ?? initialMs;
  const elapsedMs =
    game.status === "active" && game.last_move_at
      ? Math.max(0, now - new Date(game.last_move_at).getTime())
      : 0;

  const whiteRemainingMs =
    game.status === "active" &&
    game.turn === "white" &&
    (game.moves?.length ?? 0) > 0
      ? Math.max(0, baseWhiteMs - elapsedMs)
      : baseWhiteMs;
  const blackRemainingMs =
    game.status === "active" &&
    game.turn === "black" &&
    (game.moves?.length ?? 0) > 0
      ? Math.max(0, baseBlackMs - elapsedMs)
      : baseBlackMs;

  const flaggedColor =
    game.status === "active" && (game.moves?.length ?? 0) > 0
      ? whiteRemainingMs === 0
        ? "white"
        : blackRemainingMs === 0
          ? "black"
          : null
      : null;

  const isWhite = userId === game.white_id;
  const isBlack = userId === game.black_id;
  const isPlayer = isWhite || isBlack;
  const myTurn =
    game.status === "active" &&
    !flaggedColor &&
    ((isWhite && game.turn === "white") ||
      (isBlack && game.turn === "black"));

  const orientation = isBlack ? "black" : "white";

  const whiteName = usernames[game.white_id] ?? "White";
  const blackName = game.black_id
    ? (usernames[game.black_id] ?? "Black")
    : "Waiting…";

  const topPlayer = isBlack
    ? { name: whiteName, ms: whiteRemainingMs, active: game.turn === "white" }
    : { name: blackName, ms: blackRemainingMs, active: game.turn === "black" };

  const bottomPlayer = isBlack
    ? { name: blackName, ms: blackRemainingMs, active: game.turn === "black" }
    : { name: whiteName, ms: whiteRemainingMs, active: game.turn === "white" };

  const onPieceDrop = (sourceSquare: string, targetSquare: string) => {
    if (!myTurn || busy) return false;

    const prevGame = game;
    const next = new Chess(game.fen === "start" ? undefined : game.fen);

    try {
      const move = next.move({
        from: sourceSquare,
        to: targetSquare,
        promotion: "q",
      });

      if (!move) return false;

      const nextTurn = next.turn() === "w" ? "white" : "black";
      const history = next.history({ verbose: true }).map((item) => ({
        from: item.from,
        to: item.to,
        san: item.san,
        color: item.color,
      }));

      const moveTimestamp = new Date().toISOString();
      const nextWhiteMs =
        game.turn === "white"
          ? Math.max(0, whiteRemainingMs + incrementMs)
          : baseWhiteMs;
      const nextBlackMs =
        game.turn === "black"
          ? Math.max(0, blackRemainingMs + incrementMs)
          : baseBlackMs;

      setGame({
        ...game,
        fen: next.fen(),
        pgn: next.pgn(),
        moves: history,
        turn: nextTurn,
        white_time_ms: nextWhiteMs,
        black_time_ms: nextBlackMs,
        last_move_at: moveTimestamp,
      });

      setBusy(true);
      setError(null);

      void (async () => {
        const { error: moveError } = await supabase.rpc(
          "submit_multiplayer_move",
          {
            p_game_id: prevGame.id,
            p_fen: next.fen(),
            p_pgn: next.pgn(),
            p_moves: history,
            p_next_turn: nextTurn,
          },
        );

        if (moveError) {
          setError(moveError.message);
          setGame(prevGame);
        } else {
          void supabase
            .from("games")
            .update({
              white_time_ms: nextWhiteMs,
              black_time_ms: nextBlackMs,
              last_move_at: moveTimestamp,
            })
            .eq("id", prevGame.id);
        }

        setBusy(false);
      })();

      return true;
    } catch {
      return false;
    }
  };

  const runGameAction = async (
    action: "resign" | "offer" | "accept" | "decline",
  ) => {
    setBusy(true);
    setError(null);

    const result =
      action === "resign"
        ? await supabase.rpc("resign_multiplayer_game", {
            p_game_id: game.id,
          })
        : action === "offer"
          ? await supabase.rpc("offer_multiplayer_draw", {
              p_game_id: game.id,
            })
          : await supabase.rpc("respond_multiplayer_draw", {
              p_game_id: game.id,
              p_accept: action === "accept",
            });

    if (result.error) setError(result.error.message);
    setBusy(false);
  };

  const statusText = flaggedColor
    ? `Time out — ${flaggedColor === "white" ? blackName : whiteName} wins`
    : game.status === "waiting"
      ? "Waiting for an opponent"
      : game.status === "active"
        ? isPlayer
          ? myTurn
            ? "Your move"
            : "Opponent's move"
          : "Spectating live game"
        : game.winner_id
          ? game.winner_id === userId
            ? "You won"
            : "Game finished"
          : "Draw";

  const clockBadge = (ms: number, active: boolean) => {
    const low = ms < 20_000 && game.status === "active";
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-lg font-extrabold tabular-nums transition-colors ${
          low
            ? "animate-pulse bg-rose-600 text-white"
            : active && game.status === "active"
              ? "bg-brand text-primary-foreground shadow-glow"
              : "bg-secondary text-foreground"
        }`}
      >
        <Clock className="size-4" />
        {formatClock(ms)}
      </span>
    );
  };

  return (
    <main className="mx-auto min-h-screen max-w-6xl space-y-5 px-4 pb-12 sm:px-6">
      <Link
        to="/lobby"
        className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to Lobby
      </Link>

      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
            Room {game.room_code}
          </p>
          <h1 className="mt-1 text-2xl font-extrabold">Multiplayer Chess</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {statusText} · {game.time_control}
          </p>
        </div>
        {!isPlayer ? (
          <span className="inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-2 text-xs font-bold">
            <Eye className="size-4" /> Spectator
          </span>
        ) : null}
      </header>

      {game.draw_offered_by && game.draw_offered_by !== userId && isPlayer ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
          <p className="text-sm font-semibold">Your opponent offered a draw.</p>
          <div className="flex gap-2">
            <button
              onClick={() => void runGameAction("accept")}
              disabled={busy}
              className="rounded-lg bg-brand px-3 py-2 text-sm font-bold text-primary-foreground"
            >
              Accept
            </button>
            <button
              onClick={() => void runGameAction("decline")}
              disabled={busy}
              className="rounded-lg border border-border px-3 py-2 text-sm font-bold"
            >
              Decline
            </button>
          </div>
        </div>
      ) : null}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="card-surface space-y-3 p-3 sm:p-5">
          {/* Top player + clock */}
          <div className="mx-auto flex w-full max-w-[640px] items-center justify-between rounded-xl bg-secondary/50 px-3 py-2">
            <span className="font-bold">{topPlayer.name}</span>
            {clockBadge(topPlayer.ms, topPlayer.active)}
          </div>

          <div className="mx-auto w-full max-w-[640px]">
            <Chessboard
              options={{
                id: `game-${game.id}`,
                position: game.fen,
                boardOrientation: orientation,
                allowDragging: myTurn && !busy,
                animationDurationInMs: 0,
                onPieceDrop: ({ sourceSquare, targetSquare }) =>
                  targetSquare
                    ? onPieceDrop(sourceSquare, targetSquare)
                    : false,
              }}
            />
          </div>

          {/* Bottom player + clock */}
          <div className="mx-auto flex w-full max-w-[640px] items-center justify-between rounded-xl bg-secondary/50 px-3 py-2">
            <span className="font-bold">{bottomPlayer.name}</span>
            {clockBadge(bottomPlayer.ms, bottomPlayer.active)}
          </div>

          <div className="mx-auto flex w-full max-w-[640px] flex-wrap gap-2 pt-1">
            {isPlayer && game.status === "active" && !flaggedColor ? (
              <>
                <button
                  onClick={() => void runGameAction("offer")}
                  disabled={busy || Boolean(game.draw_offered_by)}
                  className="inline-flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm font-bold disabled:opacity-50"
                >
                  <Handshake className="size-4" /> Offer draw
                </button>
                <button
                  onClick={() => void runGameAction("resign")}
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-xl border border-destructive/40 px-3 py-2 text-sm font-bold text-destructive disabled:opacity-50"
                >
                  <Flag className="size-4" /> Resign
                </button>
              </>
            ) : null}
          </div>

          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </section>

        <div className="space-y-4">
          {/* Lichess-style move list */}
          <section className="card-surface p-4">
            <h2 className="mb-2 text-xs font-bold tracking-wider text-muted-foreground uppercase">
              Moves
            </h2>
            {movePairs.length === 0 ? (
              <p className="text-xs text-muted-foreground">No moves yet.</p>
            ) : (
              <div className="max-h-48 overflow-y-auto font-mono text-sm">
                {movePairs.map((pair) => (
                  <div
                    key={pair.num}
                    className="grid grid-cols-[2rem_1fr_1fr] gap-2 rounded px-1 py-0.5 odd:bg-secondary/40"
                  >
                    <span className="text-muted-foreground">{pair.num}.</span>
                    <span className="font-semibold">{pair.white ?? ""}</span>
                    <span className="font-semibold">{pair.black ?? ""}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <ChatPanel gameId={game.id} />
        </div>
      </div>
    </main>
  );
}

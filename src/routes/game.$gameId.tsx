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

/**
 * Parses a Lichess-style time control string (e.g. "3+2", "10+0", "1+0")
 * into initial clock time in milliseconds and Fischer increment in milliseconds.
 */
function parseTimeControl(tc: string): { initialMs: number; incrementMs: number } {
  const [minStr = "10", incStr = "0"] = (tc || "10+0").split("+");
  const minutes = Math.max(0.5, Number(minStr) || 10);
  const incrementSec = Math.max(0, Number(incStr) || 0);
  return {
    initialMs: Math.round(minutes * 60_000),
    incrementMs: Math.round(incrementSec * 1000),
  };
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

function computeLiveClocks(game: GameRow, nowMs: number) {
  const { initialMs, incrementMs } = parseTimeControl(game.time_control);
  const moveCount = game.moves?.length ?? 0;

  // Before the first move is played, both clocks sit at full initial time
  if (moveCount === 0) {
    return {
      initialMs,
      incrementMs,
      whiteMs: initialMs,
      blackMs: initialMs,
      activeColor: null as "white" | "black" | null,
      flaggedColor: null as "white" | "black" | null,
    };
  }

  const baseWhiteMs =
    typeof game.white_time_ms === "number" ? game.white_time_ms : initialMs;
  const baseBlackMs =
    typeof game.black_time_ms === "number" ? game.black_time_ms : initialMs;

  if (game.status !== "active") {
    return {
      initialMs,
      incrementMs,
      whiteMs: Math.max(0, baseWhiteMs),
      blackMs: Math.max(0, baseBlackMs),
      activeColor: null as "white" | "black" | null,
      flaggedColor:
        baseWhiteMs <= 0 ? "white" : baseBlackMs <= 0 ? "black" : null,
    };
  }

  const activeColor: "white" | "black" =
    game.turn === "black" ? "black" : "white";

  const lastMoveMs = game.last_move_at
    ? new Date(game.last_move_at).getTime()
    : nowMs;
  const elapsedMs = Math.max(0, nowMs - lastMoveMs);

  const whiteMs =
    activeColor === "white"
      ? Math.max(0, baseWhiteMs - elapsedMs)
      : Math.max(0, baseWhiteMs);
  const blackMs =
    activeColor === "black"
      ? Math.max(0, baseBlackMs - elapsedMs)
      : Math.max(0, baseBlackMs);

  const flaggedColor: "white" | "black" | null =
    whiteMs === 0 ? "white" : blackMs === 0 ? "black" : null;

  return {
    initialMs,
    incrementMs,
    whiteMs,
    blackMs,
    activeColor,
    flaggedColor,
  };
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
    setNow(Date.now());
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
            const incoming = payload.new as GameRow;
            if (incoming.status !== "active") {
              timeoutSentRef.current = false;
            }
            setGame((prev) => {
              if (!prev) return incoming;
              // Prevent an older RPC payload from overwriting a newer optimistic clock
              const prevMoveCount = prev.moves?.length ?? 0;
              const nextMoveCount = incoming.moves?.length ?? 0;
              if (nextMoveCount < prevMoveCount) return prev;

              const prevLast = prev.last_move_at
                ? new Date(prev.last_move_at).getTime()
                : 0;
              const nextLast = incoming.last_move_at
                ? new Date(incoming.last_move_at).getTime()
                : 0;

              if (nextMoveCount === prevMoveCount && nextLast < prevLast) {
                return {
                  ...incoming,
                  white_time_ms: prev.white_time_ms,
                  black_time_ms: prev.black_time_ms,
                  last_move_at: prev.last_move_at,
                };
              }
              return incoming;
            });
            setNow(Date.now());
            void loadProfiles([incoming.white_id, incoming.black_id ?? ""]);
          }
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [gameId, loadGame, loadProfiles]);

  // Smooth 100ms tick for active game clocks
  useEffect(() => {
    if (game?.status !== "active") return;
    const timer = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(timer);
  }, [game?.status]);

  // Persist timeout in Supabase when either player's clock hits 0
  useEffect(() => {
    if (!game || game.status !== "active" || timeoutSentRef.current) return;

    const { whiteMs, blackMs, flaggedColor } = computeLiveClocks(game, now);
    if (!flaggedColor) return;

    timeoutSentRef.current = true;
    const winnerId = flaggedColor === "white" ? game.black_id : game.white_id;

    void supabase
      .from("games")
      .update({
        status: "timeout",
        winner_id: winnerId,
        white_time_ms: whiteMs,
        black_time_ms: blackMs,
      })
      .eq("id", game.id)
      .eq("status", "active");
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

  const {
    initialMs,
    incrementMs,
    whiteMs: whiteRemainingMs,
    blackMs: blackRemainingMs,
    activeColor,
    flaggedColor,
  } = computeLiveClocks(game, now);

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
    ? { name: whiteName, ms: whiteRemainingMs, active: activeColor === "white" }
    : { name: blackName, ms: blackRemainingMs, active: activeColor === "black" };

  const bottomPlayer = isBlack
    ? { name: blackName, ms: blackRemainingMs, active: activeColor === "black" }
    : { name: whiteName, ms: whiteRemainingMs, active: activeColor === "white" };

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

      const moveNowMs = Date.now();
      const moveTimestamp = new Date(moveNowMs).toISOString();
      const currentClocks = computeLiveClocks(game, moveNowMs);

      // Stop mover's clock, add Fischer increment (after their move),
      // and leave opponent's clock ready to start immediately via last_move_at.
      const isFirstMove = (game.moves?.length ?? 0) === 0;
      const nextWhiteMs = isFirstMove
        ? initialMs + (game.turn === "white" ? incrementMs : 0)
        : game.turn === "white"
          ? Math.max(0, currentClocks.whiteMs + incrementMs)
          : currentClocks.whiteMs;

      const nextBlackMs = isFirstMove
        ? initialMs
        : game.turn === "black"
          ? Math.max(0, currentClocks.blackMs + incrementMs)
          : currentClocks.blackMs;

      setNow(moveNowMs);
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
          // Persist the exact clock handoff right after the move RPC
          await supabase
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
    const low = ms < 20_000 && game.status === "active" && active;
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
            {incrementMs > 0 ? ` (+${incrementMs / 1000}s/move)` : ""}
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

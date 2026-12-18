import { createFileRoute, Link } from "@tanstack/react-router";
import { Chess } from "chess.js";
import { Chessboard } from "react-chessboard";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Flag, Handshake, Eye, ArrowLeft } from "lucide-react";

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
  created_at: string;
}

function MultiplayerGamePage() {
  const { gameId } = Route.useParams();
  const [game, setGame] = useState<GameRow | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadGame = useCallback(async () => {
    const [{ data: auth }, { data, error: loadError }] = await Promise.all([
      supabase.auth.getUser(),
      supabase.from("games").select("*").eq("id", gameId).single(),
    ]);

    setUserId(auth.user?.id ?? null);

    if (loadError) setError(loadError.message);
    else setGame(data as GameRow);
  }, [gameId]);

  useEffect(() => {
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
            setGame(payload.new as GameRow);
          }
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [gameId, loadGame]);

  const chess = useMemo(() => {
    const instance = new Chess();
    if (game?.fen) {
      try {
        instance.load(game.fen);
      } catch {
        // The server-provided position is invalid; the move handler will
        // remain disabled until the game can be reloaded.
      }
    }
    return instance;
  }, [game?.fen]);

  if (!game) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-10">
        <p className="text-muted-foreground">Loading game…</p>
        {error ? <p role="alert">{error}</p> : null}
      </main>
    );
  }

  const isWhite = userId === game.white_id;
  const isBlack = userId === game.black_id;
  const isPlayer = isWhite || isBlack;
  const myTurn =
    game.status === "active" &&
    ((isWhite && game.turn === "white") ||
      (isBlack && game.turn === "black"));

  const orientation = isBlack ? "black" : "white";

  const onPieceDrop = async (sourceSquare: string, targetSquare: string) => {
    if (!myTurn || busy) return false;

    const next = new Chess(game.fen);

    try {
      const move = next.move({
        from: sourceSquare,
        to: targetSquare,
        promotion: "q",
      });

      if (!move) return false;

      setBusy(true);
      setError(null);

      const nextTurn = next.turn() === "w" ? "white" : "black";
      const history = next.history({ verbose: true }).map((item) => ({
        from: item.from,
        to: item.to,
        san: item.san,
        color: item.color,
      }));

      const { error: moveError } = await supabase.rpc(
        "submit_multiplayer_move",
        {
          p_game_id: game.id,
          p_fen: next.fen(),
          p_pgn: next.pgn(),
          p_moves: history,
          p_next_turn: nextTurn,
        },
      );

      if (moveError) {
        setError(moveError.message);
        return false;
      }

      // Realtime will deliver the canonical row to both players/spectators.
      return true;
    } catch {
      return false;
    } finally {
      setBusy(false);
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

  const statusText =
    game.status === "waiting"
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

  return (
    <main className="mx-auto min-h-screen max-w-6xl space-y-5 px-4 py-6 sm:px-6">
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
        <section className="card-surface p-3 sm:p-5">
          <div className="mx-auto w-full max-w-[640px]">
            <Chessboard
              options={{
                id: `game-${game.id}`,
                position: game.fen,
                boardOrientation: orientation,
                allowDragging: myTurn && !busy,
                animationDurationInMs: 180,
                onPieceDrop: ({ sourceSquare, targetSquare }) =>
                  targetSquare
                    ? onPieceDrop(sourceSquare, targetSquare)
                    : false,
              }}
            />
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {isPlayer && game.status === "active" ? (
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
            <p role="alert" className="mt-3 text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </section>

        <ChatPanel gameId={game.id} />
      </div>
    </main>
  );
}

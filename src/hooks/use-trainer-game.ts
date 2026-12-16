import { Chess, type Color, type Move, type Square } from "chess.js";
import { useCallback, useEffect, useRef, useState } from "react";

import { reviewMove, type MoveReview } from "@/lib/chess/coach";
import { getEngine, type Analysis } from "@/lib/chess/engine";
import type { Quality } from "@/lib/chess/quality";
import { pickMove, type PromotionPiece } from "@/lib/chess/tactics";
import type { Tier } from "@/lib/chess/tiers";

export interface Ply {
  san: string;
  from: string;
  to: string;
  color: Color;
  quality: Quality | null;
  /** The player's graded move; null for the coach's moves and while grading. */
  review: MoveReview | null;
  /** The position after this move. */
  fenAfter: string;
}

/** A move that was stepped back over on the analysis board and can be replayed. */
interface FuturePly {
  ply: Ply;
  from: string;
  to: string;
}

/** "warning": the player's move is on the board, waiting for them to keep or rethink it. */
/** How a game against the computer ended, for the player. */
export type Outcome = "win" | "loss" | "draw";

export type GameStatus = "idle" | "grading" | "thinking" | "warning";

interface Options {
  /** The coach answers the player's moves; otherwise the player moves both sides. */
  versusCoach: boolean;
  tier: Tier;
  initialFen?: string;
  /** Pause on a mistake or blunder so the player can rethink it. */
  warn?: boolean;
  onReview?: (review: MoveReview) => void;
}

interface Paused {
  gen: number;
  result: MoveReview;
  before: Analysis;
  after: Analysis;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function resultOf(chess: Chess): string | null {
  if (chess.isCheckmate()) return `Checkmate — ${chess.turn() === "w" ? "Black" : "White"} wins`;
  if (chess.isStalemate()) return "Draw by stalemate";
  if (chess.isInsufficientMaterial()) return "Draw — not enough material to mate";
  if (chess.isThreefoldRepetition()) return "Draw by repetition";
  if (chess.isDraw()) return "Draw";
  return null;
}

export function useTrainerGame({ versusCoach, tier, initialFen, warn = false, onReview }: Options) {
  const [initial] = useState(() => new Chess(initialFen));
  const chessRef = useRef<Chess>(initial);
  const generation = useRef(0);
  const tierRef = useRef(tier);
  const onReviewRef = useRef(onReview);
  const warnRef = useRef(warn);
  const pausedRef = useRef<Paused | null>(null);
  const playerRef = useRef<Color>("w");
  useEffect(() => {
    tierRef.current = tier;
    onReviewRef.current = onReview;
    warnRef.current = warn;
  });

  const [fen, setFen] = useState(() => chessRef.current.fen());
  const [plies, setPlies] = useState<Ply[]>([]);
  const [review, setReview] = useState<MoveReview | null>(null);
  const [warning, setWarning] = useState<MoveReview | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [status, setStatus] = useState<GameStatus>("idle");
  const [engineError, setEngineError] = useState<string | null>(null);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [playerColor, setPlayerColorState] = useState<Color>("w");
  const [promotion, setPromotion] = useState<{
    from: string;
    to: string;
    color: Color;
    fen: string;
  } | null>(null);
  const [future, setFuture] = useState<FuturePly[]>([]);
  const [startFen, setStartFen] = useState(() => chessRef.current.fen());
  const [gameId, setGameId] = useState(0);
  /** The side that resigned, or null. */
  const [resigned, setResigned] = useState<Color | null>(null);

  const fail = useCallback((error: unknown) => {
    setEngineError(error instanceof Error ? error.message : "The engine stopped responding");
    setStatus("idle");
  }, []);

  const analyseCurrent = useCallback(
    async (gen: number) => {
      try {
        const result = await getEngine().analyse(chessRef.current.fen());
        if (gen === generation.current) setAnalysis(result);
      } catch (error) {
        if (gen === generation.current) fail(error);
      }
    },
    [fail],
  );

  const coachReply = useCallback(
    async (gen: number) => {
      const chess = chessRef.current;
      setStatus("thinking");
      try {
        const [uci] = await Promise.all([
          getEngine().play(chess.fen(), tierRef.current.opponent),
          sleep(450),
        ]);
        if (gen !== generation.current) return;
        const move = chess
          .moves({ verbose: true })
          .find((m) => m.from + m.to + (m.promotion ?? "") === uci);
        if (move) {
          chess.move(move.san);
          setPlies((list) => [
            ...list,
            {
              san: move.san,
              from: move.from,
              to: move.to,
              color: move.color,
              quality: null,
              review: null,
              fenAfter: move.after,
            },
          ]);
          setLastMove({ from: move.from, to: move.to });
          setFen(chess.fen());
        }
        setStatus("idle");
        void analyseCurrent(gen);
      } catch (error) {
        if (gen === generation.current) fail(error);
      }
    },
    [analyseCurrent, fail],
  );

  /** Lets a graded move stand: shows the review and hands the turn over. */
  const settle = useCallback(
    async (gen: number, result: MoveReview, after: Analysis, assisted: boolean) => {
      setReview(result);
      setAnalysis(after);
      setPlies((list) => {
        const index = list.length - 1;
        return list.map((ply, i) =>
          i === index ? { ...ply, quality: result.quality, review: result } : ply,
        );
      });
      // A move the coach played for the player says nothing about their accuracy.
      if (!assisted) onReviewRef.current?.(result);
      if (versusCoach && !chessRef.current.isGameOver()) await coachReply(gen);
      else setStatus("idle");
    },
    [coachReply, versusCoach],
  );

  const grade = useCallback(
    async (gen: number, move: Move, assisted: boolean) => {
      try {
        const engine = getEngine();
        const before = await engine.analyse(move.before);
        const after = await engine.analyse(move.after);
        if (gen !== generation.current) return;
        const result = reviewMove({ tier: tierRef.current.id, move, before, after });
        const serious = result.quality === "mistake" || result.quality === "blunder";
        if (warnRef.current && serious && !assisted) {
          pausedRef.current = { gen, result, before, after };
          setWarning(result);
          setStatus("warning");
          return;
        }
        await settle(gen, result, after, assisted);
      } catch (error) {
        if (gen === generation.current) fail(error);
      }
    },
    [fail, settle],
  );

  /**
   * Plays the player's move when it is legal. A pawn reaching the last rank
   * waits for a piece choice instead (see `pendingPromotion`). `assisted`
   * marks a move the coach played on the player's behalf.
   */
  const tryMove = useCallback(
    (from: string, to: string, piece?: PromotionPiece, assisted = false): boolean => {
      const chess = chessRef.current;
      if (status !== "idle" || resigned || chess.isGameOver()) return false;
      if (versusCoach && chess.turn() !== playerRef.current) return false;
      const candidate = pickMove(chess.moves({ verbose: true }), from, to, piece);
      if (candidate === null) return false;
      if (candidate === "promotion") {
        setPromotion({ from, to, color: chess.turn(), fen: chess.fen() });
        return false;
      }
      const move = chess.move(candidate.san);
      setPromotion(null);
      // Replaying the next stepped-back move keeps the rest of the line; anything else starts a new one.
      setFuture((list) => (list[0]?.ply.san === move.san ? list.slice(1) : []));
      const gen = ++generation.current;
      setPlies((list) => [
        ...list,
        {
          san: move.san,
          from: move.from,
          to: move.to,
          color: move.color,
          quality: null,
          review: null,
          fenAfter: move.after,
        },
      ]);
      setLastMove({ from: move.from, to: move.to });
      setFen(chess.fen());
      setStatus("grading");
      void grade(gen, move, assisted);
      return true;
    },
    [grade, resigned, status, versusCoach],
  );

  /** After a coach warning: keep the move anyway. */
  const playAnyway = useCallback(() => {
    const paused = pausedRef.current;
    if (!paused || paused.gen !== generation.current) return;
    pausedRef.current = null;
    setWarning(null);
    setStatus("grading");
    settle(paused.gen, paused.result, paused.after, false).catch((error: unknown) => {
      if (paused.gen === generation.current) fail(error);
    });
  }, [fail, settle]);

  /** After a coach warning: take the move back, ungraded. */
  const rethink = useCallback(() => {
    const paused = pausedRef.current;
    if (!paused || paused.gen !== generation.current) return;
    const chess = chessRef.current;
    pausedRef.current = null;
    chess.undo();
    generation.current += 1;
    const previous = chess.history({ verbose: true }).at(-1);
    setPlies((list) => list.slice(0, -1));
    setLastMove(previous ? { from: previous.from, to: previous.to } : null);
    setWarning(null);
    setAnalysis(paused.before);
    setFen(chess.fen());
    setStatus("idle");
  }, []);

  /** Takes back the player's last move, and the coach's answer to it. */
  const undo = useCallback(() => {
    const chess = chessRef.current;
    if (status !== "idle" || resigned) return;
    let count = 1;
    if (versusCoach && chess.turn() === playerRef.current) count = 2;
    count = Math.min(count, chess.history().length);
    if (count === 0) return;
    for (let i = 0; i < count; i++) chess.undo();
    const gen = ++generation.current;
    const previous = chess.history({ verbose: true }).at(-1);
    setPlies((list) => list.slice(0, list.length - count));
    setFuture([]);
    setLastMove(previous ? { from: previous.from, to: previous.to } : null);
    setReview(null);
    setFen(chess.fen());
    if (versusCoach && chess.turn() !== playerRef.current) void coachReply(gen);
    else void analyseCurrent(gen);
  }, [analyseCurrent, coachReply, resigned, status, versusCoach]);

  /** Gives up a game against the computer; whatever the engine was doing is dropped. */
  const resign = useCallback(() => {
    if (!versusCoach || resigned || chessRef.current.isGameOver()) return;
    generation.current += 1;
    pausedRef.current = null;
    setWarning(null);
    setPromotion(null);
    setStatus("idle");
    setResigned(playerRef.current);
  }, [resigned, versusCoach]);

  /** Steps back or forward so that `count` moves are on the board. */
  const goTo = useCallback(
    (count: number) => {
      const chess = chessRef.current;
      if (status !== "idle") return;
      const target = Math.max(0, Math.min(count, plies.length + future.length));
      if (target === plies.length) return;
      let nextPlies: Ply[];
      let nextFuture: FuturePly[];
      if (target < plies.length) {
        const history = chess.history({ verbose: true });
        const undone = plies.slice(target).map((ply, i) => {
          const move = history[target + i];
          return { ply, from: move?.from ?? "", to: move?.to ?? "" };
        });
        for (let i = target; i < plies.length; i++) chess.undo();
        nextPlies = plies.slice(0, target);
        nextFuture = [...undone, ...future];
      } else {
        const redone = future.slice(0, target - plies.length);
        for (const item of redone) chess.move(item.ply.san);
        nextPlies = [...plies, ...redone.map((item) => item.ply)];
        nextFuture = future.slice(redone.length);
      }
      const gen = ++generation.current;
      const previous = chess.history({ verbose: true }).at(-1);
      setPlies(nextPlies);
      setFuture(nextFuture);
      setLastMove(previous ? { from: previous.from, to: previous.to } : null);
      setReview(nextPlies.at(-1)?.review ?? null);
      setPromotion(null);
      setFen(chess.fen());
      void analyseCurrent(gen);
    },
    [analyseCurrent, future, plies, status],
  );

  const reset = useCallback(
    (options?: { fen?: string; playerColor?: Color }) => {
      const chess = options?.fen ? new Chess(options.fen) : new Chess();
      chessRef.current = chess;
      if (options?.playerColor) {
        playerRef.current = options.playerColor;
        setPlayerColorState(options.playerColor);
      }
      const gen = ++generation.current;
      pausedRef.current = null;
      setPlies([]);
      setFuture([]);
      setReview(null);
      setWarning(null);
      setAnalysis(null);
      setLastMove(null);
      setEngineError(null);
      setPromotion(null);
      setResigned(null);
      setGameId((id) => id + 1);
      setStartFen(chess.fen());
      setFen(chess.fen());
      if (versusCoach && chess.turn() !== playerRef.current) void coachReply(gen);
      else {
        setStatus("idle");
        void analyseCurrent(gen);
      }
    },
    [analyseCurrent, coachReply, versusCoach],
  );

  useEffect(() => {
    void analyseCurrent(generation.current);
  }, [analyseCurrent]);

  const legalTargets = useCallback(
    (square: string): string[] =>
      chessRef.current.moves({ square: square as Square, verbose: true }).map((m) => m.to),
    // The position decides the answer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fen],
  );

  const chess = chessRef.current;
  const turn = chess.turn();
  // A pending choice only lives for the position it was made in.
  const pendingPromotion = promotion && promotion.fen === fen ? promotion : null;
  const result = resigned
    ? `You resigned — ${resigned === "w" ? "Black" : "White"} wins`
    : resultOf(chess);
  let outcome: Outcome | null = null;
  if (versusCoach && result) {
    if (resigned) outcome = "loss";
    else if (chess.isCheckmate()) outcome = turn === playerColor ? "loss" : "win";
    else outcome = "draw";
  }
  return {
    fen,
    turn,
    plies,
    /** Stepped-back moves that `goTo` can replay, next one first. */
    upcoming: future.map((item) => item.ply),
    review,
    /** The move the coach is asking the player to rethink, or null. */
    warning: status === "warning" ? warning : null,
    analysis,
    status,
    engineError,
    lastMove,
    playerColor,
    inCheck: chess.isCheck(),
    result,
    /** Set once a game against the computer is over. */
    outcome,
    /** Changes with every new game or loaded position. */
    gameId,
    /** The position the game or line started from. */
    startFen,
    /** The side whose pieces the player may move right now, or null. */
    movable:
      status !== "idle" || resigned || chess.isGameOver()
        ? null
        : versusCoach
          ? turn === playerColor
            ? turn
            : null
          : turn,
    canUndo: status === "idle" && !resigned && plies.length > 0,
    canStepBackward: status === "idle" && plies.length > 0,
    canStepForward: status === "idle" && future.length > 0,
    pendingPromotion,
    promote: (piece: PromotionPiece) =>
      pendingPromotion ? tryMove(pendingPromotion.from, pendingPromotion.to, piece) : false,
    cancelPromotion: () => setPromotion(null),
    tryMove,
    playAnyway,
    rethink,
    undo,
    resign,
    goTo,
    reset,
    legalTargets,
  };
}

export type TrainerGame = ReturnType<typeof useTrainerGame>;

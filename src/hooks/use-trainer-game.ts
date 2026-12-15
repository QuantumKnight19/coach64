import { Chess, type Color, type Move, type Square } from "chess.js";
import { useCallback, useEffect, useRef, useState } from "react";

import { reviewMove, type MoveReview } from "@/lib/chess/coach";
import { getEngine, type Analysis } from "@/lib/chess/engine";
import type { Quality } from "@/lib/chess/quality";
import { pickMove, type PromotionPiece } from "@/lib/chess/tactics";
import type { Tier } from "@/lib/chess/tiers";

export interface Ply {
  san: string;
  color: Color;
  quality: Quality | null;
}

export type GameStatus = "idle" | "grading" | "thinking";

interface Options {
  /** The coach answers the player's moves; otherwise the player moves both sides. */
  versusCoach: boolean;
  tier: Tier;
  initialFen?: string;
  onReview?: (review: MoveReview) => void;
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

export function useTrainerGame({ versusCoach, tier, initialFen, onReview }: Options) {
  const [initial] = useState(() => new Chess(initialFen));
  const chessRef = useRef<Chess>(initial);
  const generation = useRef(0);
  const tierRef = useRef(tier);
  const onReviewRef = useRef(onReview);
  const playerRef = useRef<Color>("w");
  useEffect(() => {
    tierRef.current = tier;
    onReviewRef.current = onReview;
  });

  const [fen, setFen] = useState(() => chessRef.current.fen());
  const [plies, setPlies] = useState<Ply[]>([]);
  const [review, setReview] = useState<MoveReview | null>(null);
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
        const move = chess.moves({ verbose: true }).find((m) => m.from + m.to + (m.promotion ?? "") === uci);
        if (move) {
          chess.move(move.san);
          setPlies((list) => [...list, { san: move.san, color: move.color, quality: null }]);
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

  const grade = useCallback(
    async (gen: number, move: Move) => {
      try {
        const engine = getEngine();
        const before = await engine.analyse(move.before);
        const after = await engine.analyse(move.after);
        if (gen !== generation.current) return;
        const result = reviewMove({ tier: tierRef.current.id, move, before, after });
        setReview(result);
        setAnalysis(after);
        setPlies((list) => {
          const index = list.length - 1;
          return list.map((ply, i) => (i === index ? { ...ply, quality: result.quality } : ply));
        });
        onReviewRef.current?.(result);
        if (versusCoach && !chessRef.current.isGameOver()) await coachReply(gen);
        else setStatus("idle");
      } catch (error) {
        if (gen === generation.current) fail(error);
      }
    },
    [coachReply, fail, versusCoach],
  );

  /**
   * Plays the player's move when it is legal. A pawn reaching the last rank
   * waits for a piece choice instead (see `pendingPromotion`).
   */
  const tryMove = useCallback(
    (from: string, to: string, piece?: PromotionPiece): boolean => {
      const chess = chessRef.current;
      if (status !== "idle" || chess.isGameOver()) return false;
      if (versusCoach && chess.turn() !== playerRef.current) return false;
      const candidate = pickMove(chess.moves({ verbose: true }), from, to, piece);
      if (candidate === null) return false;
      if (candidate === "promotion") {
        setPromotion({ from, to, color: chess.turn(), fen: chess.fen() });
        return false;
      }
      const move = chess.move(candidate.san);
      setPromotion(null);
      const gen = ++generation.current;
      setPlies((list) => [...list, { san: move.san, color: move.color, quality: null }]);
      setLastMove({ from: move.from, to: move.to });
      setFen(chess.fen());
      setStatus("grading");
      void grade(gen, move);
      return true;
    },
    [grade, status, versusCoach],
  );

  /** Takes back the player's last move, and the coach's answer to it. */
  const undo = useCallback(() => {
    const chess = chessRef.current;
    if (status !== "idle") return;
    let count = 1;
    if (versusCoach && chess.turn() === playerRef.current) count = 2;
    count = Math.min(count, chess.history().length);
    if (count === 0) return;
    for (let i = 0; i < count; i++) chess.undo();
    const gen = ++generation.current;
    const previous = chess.history({ verbose: true }).at(-1);
    setPlies((list) => list.slice(0, list.length - count));
    setLastMove(previous ? { from: previous.from, to: previous.to } : null);
    setReview(null);
    setFen(chess.fen());
    if (versusCoach && chess.turn() !== playerRef.current) void coachReply(gen);
    else void analyseCurrent(gen);
  }, [analyseCurrent, coachReply, status, versusCoach]);

  const reset = useCallback(
    (options?: { fen?: string; playerColor?: Color }) => {
      const chess = options?.fen ? new Chess(options.fen) : new Chess();
      chessRef.current = chess;
      if (options?.playerColor) {
        playerRef.current = options.playerColor;
        setPlayerColorState(options.playerColor);
      }
      const gen = ++generation.current;
      setPlies([]);
      setReview(null);
      setAnalysis(null);
      setLastMove(null);
      setEngineError(null);
      setPromotion(null);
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
  return {
    fen,
    turn,
    plies,
    review,
    analysis,
    status,
    engineError,
    lastMove,
    playerColor,
    inCheck: chess.isCheck(),
    result: resultOf(chess),
    /** The side whose pieces the player may move right now, or null. */
    movable: status !== "idle" || chess.isGameOver() ? null : versusCoach ? (turn === playerColor ? turn : null) : turn,
    canUndo: status === "idle" && plies.length > 0,
    pendingPromotion,
    promote: (piece: PromotionPiece) =>
      pendingPromotion ? tryMove(pendingPromotion.from, pendingPromotion.to, piece) : false,
    cancelPromotion: () => setPromotion(null),
    tryMove,
    undo,
    reset,
    legalTargets,
  };
}

export type TrainerGame = ReturnType<typeof useTrainerGame>;

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Chessboard, defaultArrowOptions, defaultPieces } from "react-chessboard";
import type { CSSProperties } from "react";

import type { TrainerGame } from "@/hooks/use-trainer-game";
import { formatEval, winPercent } from "@/lib/chess/quality";
import { PIECE_NAME, PROMOTION_PIECES } from "@/lib/chess/tactics";

export interface BoardArrow {
  startSquare: string;
  endSquare: string;
  color: string;
}

/** A square ringed to go with an arrow. */
export interface BoardMark {
  square: string;
  color: string;
}

const ARROW_OPTIONS = {
  ...defaultArrowOptions,
  opacity: 0.6,
  arrowWidthDenominator: 6,
  arrowStartOffset: 0.2,
};

/** The piece choice shown over the promotion square, queen nearest the pawn's last rank. */
function PromotionPicker({
  game,
  orientation,
}: {
  game: TrainerGame;
  orientation: "white" | "black";
}) {
  const pending = game.pendingPromotion;
  const cancel = game.cancelPromotion;
  const open = pending !== null;
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") cancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, cancel]);
  if (!pending) return null;

  const file = "abcdefgh".indexOf(pending.to.charAt(0));
  const column = orientation === "white" ? file : 7 - file;
  const atTop = (pending.color === "w") === (orientation === "white");
  return (
    <div className="absolute inset-0 z-20">
      <button
        type="button"
        aria-label="Cancel promotion"
        onClick={cancel}
        className="absolute inset-0 cursor-default bg-promotion-veil"
      />
      <div
        role="dialog"
        aria-label="Choose a piece to promote to"
        className={`absolute flex w-[12.5%] animate-rise overflow-hidden rounded-xl bg-card shadow-glow ring-1 ring-border ${
          atTop ? "top-0 flex-col" : "bottom-0 flex-col-reverse"
        }`}
        style={{ left: `${column * 12.5}%` }}
      >
        {PROMOTION_PIECES.map((piece, index) => {
          const render = defaultPieces[pending.color + piece.toUpperCase()];
          return (
            <button
              key={piece}
              type="button"
              autoFocus={index === 0}
              aria-label={`Promote to ${PIECE_NAME[piece]}`}
              onClick={() => game.promote(piece)}
              className="aspect-square w-full p-[8%] transition-colors hover:bg-sky-soft focus-visible:bg-indigo-soft focus-visible:outline-hidden"
            >
              {render ? render() : piece.toUpperCase()}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function kingSquare(fen: string, color: "w" | "b"): string | null {
  const rows = (fen.split(" ")[0] ?? "").split("/");
  const king = color === "w" ? "K" : "k";
  for (let r = 0; r < rows.length; r++) {
    let file = 0;
    for (const char of rows[r] ?? "") {
      if (/\d/.test(char)) file += Number(char);
      else {
        if (char === king) return "abcdefgh".charAt(file) + String(8 - r);
        file += 1;
      }
    }
  }
  return null;
}

function EvalBar({ game, orientation }: { game: TrainerGame; orientation: "white" | "black" }) {
  const analysis = game.analysis;
  const white = analysis ? winPercent(analysis.cp) : 50;
  const label = analysis ? formatEval(analysis.cp, analysis.mate) : "…";
  return (
    <div
      className="flex w-9 shrink-0 flex-col items-center gap-2"
      aria-label={`Evaluation ${label}`}
    >
      <div className="relative w-4 flex-1 overflow-hidden rounded-full bg-eval-dark shadow-card ring-1 ring-border">
        <div
          data-testid="eval-fill"
          className={`absolute inset-x-0 bg-eval-light transition-[height] duration-700 ease-out ${
            orientation === "white" ? "bottom-0" : "top-0"
          }`}
          style={{ height: `${white}%` }}
        />
        <div className="absolute inset-x-0 top-1/2 h-px bg-sky" />
      </div>
      <span
        data-testid="eval-label"
        className="font-mono text-[11px] font-semibold text-muted-foreground tabular-nums"
      >
        {label}
      </span>
    </div>
  );
}

export function Board({
  game,
  orientation,
  arrows,
  marks,
  showEval = true,
  glow = false,
  onStep,
  canStepBackward = game.canStepBackward,
  canStepForward = game.canStepForward,
  navigation,
}: {
  game: TrainerGame;
  orientation: "white" | "black";
  arrows: BoardArrow[];
  marks: BoardMark[];
  /** The evaluation bar is a hint, so the test mode leaves it out. */
  showEval?: boolean;
  /** Makes the arrows glow, for the coach's exact-move hint. */
  glow?: boolean;
  onStep?: (direction: -1 | 1) => void;
  canStepBackward?: boolean;
  canStepForward?: boolean;
  navigation?: { current: number; total: number };
}) {
  const [picked, setPicked] = useState<{ square: string; fen: string } | null>(null);
  // A selection only lives for the position it was made in.
  const selected = picked && picked.fen === game.fen ? picked.square : null;
  const targets = useMemo(() => (selected ? game.legalTargets(selected) : []), [selected, game]);
  const goTo = game.goTo;
  const moveCount = game.plies.length;
  const step = useCallback(
    (direction: -1 | 1) => {
      if (onStep) onStep(direction);
      else goTo(moveCount + direction);
    },
    [goTo, moveCount, onStep],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.closest("input, textarea, select, [contenteditable='true']"))
      ) {
        return;
      }
      if (event.key === "ArrowLeft" && canStepBackward) {
        event.preventDefault();
        step(-1);
      } else if (event.key === "ArrowRight" && canStepForward) {
        event.preventDefault();
        step(1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canStepBackward, canStepForward, step]);

  const squareStyles = useMemo(() => {
    const styles: Record<string, CSSProperties> = {};
    if (game.lastMove) {
      styles[game.lastMove.from] = { backgroundColor: "var(--board-last-move)" };
      styles[game.lastMove.to] = { backgroundColor: "var(--board-last-move)" };
    }
    if (game.inCheck) {
      const square = kingSquare(game.fen, game.turn);
      if (square) styles[square] = { backgroundColor: "var(--board-check)" };
    }
    for (const mark of marks) {
      styles[mark.square] = {
        ...styles[mark.square],
        boxShadow: `inset 0 0 0 4px color-mix(in oklch, ${mark.color} 65%, transparent)`,
      };
    }
    if (selected)
      styles[selected] = { ...styles[selected], backgroundColor: "var(--board-selected)" };
    for (const target of targets) {
      styles[target] = {
        ...styles[target],
        backgroundImage: "radial-gradient(circle, var(--board-target) 22%, transparent 24%)",
      };
    }
    return styles;
  }, [game.lastMove, game.inCheck, game.fen, game.turn, selected, targets, marks]);

  return (
    <div className="flex gap-3">
      {showEval ? <EvalBar game={game} orientation={orientation} /> : null}
      <div className="min-w-0 flex-1">
        <div
          data-testid="board"
          className={`relative overflow-hidden rounded-2xl shadow-card ring-1 ring-border ${
            glow ? "board-glow" : ""
          }`}
        >
          <PromotionPicker game={game} orientation={orientation} />
          <Chessboard
            options={{
              id: "trainer-board",
              position: game.fen,
              boardOrientation: orientation,
              animationDurationInMs: 280,
              showAnimations: true,
              allowDrawingArrows: false,
              arrows,
              arrowOptions: ARROW_OPTIONS,
              squareStyles,
              lightSquareStyle: { backgroundColor: "var(--board-light)" },
              darkSquareStyle: { backgroundColor: "var(--board-dark)" },
              dropSquareStyle: { boxShadow: "inset 0 0 0 4px var(--board-selected)" },
              canDragPiece: ({ piece }) =>
                game.movable !== null && piece.pieceType.startsWith(game.movable),
              onPieceDrop: ({ sourceSquare, targetSquare }) =>
                targetSquare ? game.tryMove(sourceSquare, targetSquare) : false,
              onSquareClick: ({ piece, square }) => {
                if (selected && targets.includes(square)) {
                  game.tryMove(selected, square);
                  setPicked(null);
                } else if (
                  piece &&
                  game.movable !== null &&
                  piece.pieceType.startsWith(game.movable)
                ) {
                  setPicked(square === selected ? null : { square, fen: game.fen });
                } else {
                  setPicked(null);
                }
              },
            }}
          />
        </div>
        <div
          className="mt-2 flex items-center justify-between gap-3"
          role="group"
          aria-label="Move navigation"
        >
          <button
            type="button"
            aria-label="Previous move"
            title="Previous move (←)"
            onClick={() => step(-1)}
            disabled={!canStepBackward}
            className="grid size-9 place-items-center rounded-full border border-border bg-card text-primary transition-colors hover:border-sky hover:bg-sky-soft focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden disabled:opacity-40"
          >
            <ChevronLeft className="size-4" />
          </button>
          <span className="text-xs font-medium text-muted-foreground" aria-live="polite">
            {navigation?.current ?? game.plies.length} /{" "}
            {navigation?.total ?? game.plies.length + game.upcoming.length} moves
          </span>
          <button
            type="button"
            aria-label="Next move"
            title="Next move (→)"
            onClick={() => step(1)}
            disabled={!canStepForward}
            className="grid size-9 place-items-center rounded-full border border-border bg-card text-primary transition-colors hover:border-sky hover:bg-sky-soft focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden disabled:opacity-40"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

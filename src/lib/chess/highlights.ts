import type { SavedMove } from "./stats-store";

/** A saved move that can be shown again: it kept its notation and position. */
export type NotableMove = SavedMove & { san: string; fen: string };

export interface Highlights {
  /** Brilliant moves, newest first. */
  brilliant: NotableMove[];
  /** Mistakes and blunders, costliest first. */
  slips: NotableMove[];
}

export const MAX_HIGHLIGHTS = 3;

function isNotable(move: SavedMove): move is NotableMove {
  return move.san !== undefined && move.fen !== undefined;
}

/** The moves worth a second look on the stats page. */
export function pickHighlights(moves: readonly SavedMove[], limit = MAX_HIGHLIGHTS): Highlights {
  const notable = moves.filter(isNotable);
  const brilliant = notable
    .filter((move) => move.quality === "brilliant")
    .reverse()
    .slice(0, limit);
  const slips = notable
    .filter((move) => move.quality === "mistake" || move.quality === "blunder")
    .sort((a, b) => (b.cpLoss ?? 0) - (a.cpLoss ?? 0) || a.accuracy - b.accuracy)
    .slice(0, limit);
  return { brilliant, slips };
}

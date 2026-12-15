import type { MoveReview } from "./coach";
import { summarize, type Quality } from "./quality";

/** A graded move and where it sits in the game (0 = White's first move). */
export interface ReviewedMove {
  ply: number;
  review: MoveReview;
}

export interface GameSummary {
  moves: number;
  accuracy: number;
  counts: Record<Quality, number>;
  /** Slips where a mate, a winning capture or a strong check was on the board. */
  missedTactics: ReviewedMove[];
  /** The other mistakes and blunders, costliest first. */
  keyMistakes: ReviewedMove[];
}

export const MAX_KEY_MISTAKES = 5;

const SLIPS: readonly Quality[] = ["inaccuracy", "mistake", "blunder"];
const SERIOUS: readonly Quality[] = ["mistake", "blunder"];

/** The post-game breakdown of one player's graded moves. */
export function summarizeGame(items: readonly ReviewedMove[]): GameSummary {
  const totals = summarize(items.map((item) => item.review));
  const missedTactics = items.filter(({ review }) => {
    const missed =
      review.problem === "missedMate" ||
      review.problem === "missedCapture" ||
      review.problem === "missedCheck";
    return missed && SLIPS.includes(review.quality);
  });
  const keyMistakes = items
    .filter((item) => SERIOUS.includes(item.review.quality) && !missedTactics.includes(item))
    .sort((a, b) => a.review.accuracy - b.review.accuracy || a.ply - b.ply)
    .slice(0, MAX_KEY_MISTAKES);
  return { ...totals, missedTactics, keyMistakes };
}

/** "12. Nf3" for White's moves, "12… Nf6" for Black's. */
export function moveLabel(item: ReviewedMove): string {
  const number = Math.floor(item.ply / 2) + 1;
  return `${number}${item.ply % 2 === 0 ? "." : "…"} ${item.review.san}`;
}

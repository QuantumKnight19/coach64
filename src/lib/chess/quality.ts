export const QUALITIES = ["brilliant", "best", "good", "inaccuracy", "mistake", "blunder"] as const;
export type Quality = (typeof QUALITIES)[number];

export const QUALITY_LABEL: Record<Quality, string> = {
  brilliant: "Brilliant",
  best: "Best",
  good: "Good",
  inaccuracy: "Inaccuracy",
  mistake: "Mistake",
  blunder: "Blunder",
};

/** Win-percentage points a move may give up before it drops to the next label. */
export const LOSS_LIMIT = { best: 2, good: 6, inaccuracy: 12, mistake: 22 } as const;

/** Chance of winning (0-100) for the side whose centipawn score this is. */
export function winPercent(cp: number): number {
  const clamped = Math.max(-1000, Math.min(1000, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

export interface ClassifyInput {
  /** Mover's winning chances before and after the move, 0-100. */
  winBefore: number;
  winAfter: number;
  /** The move is the engine's first choice. */
  playedBest: boolean;
  /** The move deliberately leaves a piece to be taken. */
  sacrifice: boolean;
}

export function winLoss(input: Pick<ClassifyInput, "winBefore" | "winAfter" | "playedBest">) {
  if (input.playedBest) return 0;
  return Math.max(0, input.winBefore - input.winAfter);
}

export function classifyMove(input: ClassifyInput): Quality {
  const loss = winLoss(input);
  if (loss < LOSS_LIMIT.best) {
    // A sound sacrifice only counts while the game is still in the balance.
    if (input.sacrifice && input.winAfter >= 50 && input.winBefore < 95) return "brilliant";
    return "best";
  }
  if (loss < LOSS_LIMIT.good) return "good";
  if (loss < LOSS_LIMIT.inaccuracy) return "inaccuracy";
  if (loss < LOSS_LIMIT.mistake) return "mistake";
  return "blunder";
}

/** Accuracy score (0-100) for one move from the winning chances it gave up. */
export function moveAccuracy(loss: number): number {
  if (loss <= 0) return 100;
  const raw = 103.1668 * Math.exp(-0.04354 * Math.max(0, loss)) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

export interface GradedMove {
  quality: Quality;
  accuracy: number;
}

export interface SessionSummary {
  moves: number;
  accuracy: number;
  counts: Record<Quality, number>;
}

export function summarize(moves: readonly GradedMove[]): SessionSummary {
  const counts: Record<Quality, number> = {
    brilliant: 0,
    best: 0,
    good: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
  };
  let total = 0;
  for (const move of moves) {
    counts[move.quality] += 1;
    total += move.accuracy;
  }
  return { moves: moves.length, accuracy: moves.length ? total / moves.length : 0, counts };
}

export function formatEval(cp: number, mate: number | null): string {
  if (mate === 0) return cp > 0 ? "1-0" : "0-1";
  if (mate !== null) return `${mate < 0 ? "-" : "+"}M${Math.abs(mate)}`;
  const pawns = cp / 100;
  return `${pawns > 0 ? "+" : ""}${pawns.toFixed(1)}`;
}

/** Rolling average accuracy after each move, over the last `window` moves. */
export function accuracyTrend(moves: readonly GradedMove[], window = 10): number[] {
  const trend: number[] = [];
  let sum = 0;
  moves.forEach((move, index) => {
    sum += move.accuracy;
    const dropped = moves[index - window];
    if (dropped) sum -= dropped.accuracy;
    trend.push(sum / Math.min(index + 1, window));
  });
  return trend;
}

/** Engine scores beyond this many centipawns count as this, so a mate score can't swamp an average. */
export const CP_CAP = 1000;

/** Centipawns a move gave up, from the mover's score before and after it. */
export function centipawnLoss(cpBefore: number, cpAfter: number, playedBest: boolean): number {
  if (playedBest) return 0;
  const cap = (cp: number) => Math.max(-CP_CAP, Math.min(CP_CAP, cp));
  return Math.max(0, cap(cpBefore) - cap(cpAfter));
}

/** Average centipawn loss over the moves that recorded one; null when none did. */
export function averageCpLoss(moves: readonly { cpLoss?: number }[]): number | null {
  let sum = 0;
  let count = 0;
  for (const move of moves) {
    if (move.cpLoss === undefined) continue;
    sum += move.cpLoss;
    count += 1;
  }
  return count ? sum / count : null;
}

const CLEAN: readonly Quality[] = ["brilliant", "best", "good"];

/** The longest run of moves with no inaccuracy, mistake or blunder. */
export function longestCleanStreak(moves: readonly GradedMove[]): number {
  let best = 0;
  let run = 0;
  for (const move of moves) {
    run = CLEAN.includes(move.quality) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

export type TierId = "beginner" | "intermediate" | "club" | "advanced";

export type OpponentStrength =
  | { kind: "skill"; skill: number; depth: number; randomMoveChance: number }
  | { kind: "elo"; elo: number; moveTimeMs: number };

export interface Tier {
  id: TierId;
  name: string;
  range: string;
  coaching: string;
  opponent: OpponentStrength;
  /** Accuracy to hold before the next tier is suggested. */
  targetAccuracy: number;
}

export const TIERS: readonly Tier[] = [
  {
    id: "beginner",
    name: "Beginner",
    range: "Under 1000",
    coaching: "Simple words, piece safety first",
    opponent: { kind: "skill", skill: 0, depth: 1, randomMoveChance: 0.2 },
    targetAccuracy: 65,
  },
  {
    id: "intermediate",
    name: "Intermediate",
    range: "1000–1500",
    coaching: "Tactics and forcing moves",
    opponent: { kind: "skill", skill: 4, depth: 5, randomMoveChance: 0 },
    targetAccuracy: 75,
  },
  {
    id: "club",
    name: "Club Player",
    range: "1500–1900",
    coaching: "Plans and concrete lines",
    opponent: { kind: "elo", elo: 1750, moveTimeMs: 400 },
    targetAccuracy: 82,
  },
  {
    id: "advanced",
    name: "Advanced",
    range: "1900+",
    coaching: "Engine lines and evaluations",
    opponent: { kind: "elo", elo: 2200, moveTimeMs: 700 },
    targetAccuracy: 88,
  },
];

export const DEFAULT_TIER: TierId = "beginner";

export function getTier(id: TierId): Tier {
  return TIERS.find((tier) => tier.id === id) ?? TIERS[0]!;
}

/** Graded moves needed before a tier counts as mastered. */
export const MOVES_TO_MASTER = 30;

export interface TierProgress {
  percent: number;
  ready: boolean;
  next: Tier | null;
  movesLeft: number;
}

export function tierProgress(tier: Tier, moves: number, accuracy: number): TierProgress {
  const index = TIERS.findIndex((t) => t.id === tier.id);
  const next = TIERS[index + 1] ?? null;
  const volume = Math.min(1, moves / MOVES_TO_MASTER);
  const precision = Math.min(1, accuracy / tier.targetAccuracy);
  const ready = moves >= MOVES_TO_MASTER && accuracy >= tier.targetAccuracy;
  return {
    percent: moves === 0 ? 0 : Math.round(100 * volume * precision),
    ready,
    next,
    movesLeft: Math.max(0, MOVES_TO_MASTER - moves),
  };
}

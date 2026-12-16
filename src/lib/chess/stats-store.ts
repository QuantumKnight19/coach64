import { QUALITIES, type GradedMove, type Quality } from "./quality";
import { DEFAULT_TIER, TIERS, type TierId } from "./tiers";

/** A graded move, with the tier it was played at. */
export interface SavedMove extends GradedMove {
  tier: TierId;
  /** Centipawns the move gave up; missing on moves saved before this was tracked. */
  cpLoss?: number;
  /** The move, the position it was played from and the stronger move, for the highlights. */
  san?: string;
  fen?: string;
  better?: string;
}

export const GAME_OUTCOMES = ["win", "loss", "draw"] as const;
export type GameOutcome = (typeof GAME_OUTCOMES)[number];
export const GAME_MODES = ["coach", "test"] as const;
export type GameMode = (typeof GAME_MODES)[number];

/** A finished game against the computer. */
export interface SavedGame {
  outcome: GameOutcome;
  mode: GameMode;
  tier: TierId;
}

export interface SavedStats {
  tier: TierId;
  moves: SavedMove[];
  games: SavedGame[];
}

export const STATS_KEY = "tactica.stats.v1";
/** Oldest moves drop off past this, so the saved history stays small. */
export const MAX_SAVED_MOVES = 1000;
export const MAX_SAVED_GAMES = 500;
const MAX_TEXT = 120;

const EMPTY: SavedStats = { tier: DEFAULT_TIER, moves: [], games: [] };

function isTier(value: unknown): value is TierId {
  return TIERS.some((tier) => tier.id === value);
}

function isQuality(value: unknown): value is Quality {
  return QUALITIES.some((quality) => quality === value);
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= MAX_TEXT;
}

function listOf(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null);
}

/** Reads saved stats, dropping anything that is not a well-formed move or game. */
export function parseStats(raw: string | null): SavedStats {
  if (!raw) return EMPTY;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return EMPTY;
  }
  if (typeof data !== "object" || data === null) return EMPTY;
  const record = data as Record<string, unknown>;
  const tier = isTier(record["tier"]) ? record["tier"] : DEFAULT_TIER;
  const moves: SavedMove[] = [];
  for (const entry of listOf(record["moves"])) {
    const accuracy = entry["accuracy"];
    const quality = entry["quality"];
    if (!isQuality(quality) || typeof accuracy !== "number" || !Number.isFinite(accuracy)) continue;
    const move: SavedMove = {
      quality,
      accuracy: Math.max(0, Math.min(100, accuracy)),
      tier: isTier(entry["tier"]) ? entry["tier"] : tier,
    };
    const cpLoss = entry["cpLoss"];
    if (typeof cpLoss === "number" && Number.isFinite(cpLoss)) move.cpLoss = Math.max(0, cpLoss);
    if (isText(entry["san"])) move.san = entry["san"];
    if (isText(entry["fen"])) move.fen = entry["fen"];
    if (isText(entry["better"])) move.better = entry["better"];
    moves.push(move);
  }
  const games: SavedGame[] = [];
  for (const entry of listOf(record["games"])) {
    const outcome = GAME_OUTCOMES.find((value) => value === entry["outcome"]);
    const mode = GAME_MODES.find((value) => value === entry["mode"]);
    if (!outcome || !mode) continue;
    games.push({ outcome, mode, tier: isTier(entry["tier"]) ? entry["tier"] : tier });
  }
  return { tier, moves: moves.slice(-MAX_SAVED_MOVES), games: games.slice(-MAX_SAVED_GAMES) };
}

export function serializeStats(stats: SavedStats): string {
  return JSON.stringify({
    tier: stats.tier,
    moves: stats.moves.slice(-MAX_SAVED_MOVES),
    games: stats.games.slice(-MAX_SAVED_GAMES),
  });
}

/** Browser storage can be missing or full; stats then last for the visit only. */
export function loadStats(): SavedStats {
  try {
    return parseStats(window.localStorage.getItem(STATS_KEY));
  } catch {
    return EMPTY;
  }
}

export function saveStats(stats: SavedStats): void {
  try {
    window.localStorage.setItem(STATS_KEY, serializeStats(stats));
  } catch {
    // Nothing to do: the stats stay in memory.
  }
}

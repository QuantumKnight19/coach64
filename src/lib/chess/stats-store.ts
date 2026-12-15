import { QUALITIES, type GradedMove, type Quality } from "./quality";
import { DEFAULT_TIER, TIERS, type TierId } from "./tiers";

/** A graded move, with the tier it was played at. */
export interface SavedMove extends GradedMove {
  tier: TierId;
}

export interface SavedStats {
  tier: TierId;
  moves: SavedMove[];
}

export const STATS_KEY = "tactica.stats.v1";
/** Oldest moves drop off past this, so the saved history stays small. */
export const MAX_SAVED_MOVES = 1000;

const EMPTY: SavedStats = { tier: DEFAULT_TIER, moves: [] };

function isTier(value: unknown): value is TierId {
  return TIERS.some((tier) => tier.id === value);
}

function isQuality(value: unknown): value is Quality {
  return QUALITIES.some((quality) => quality === value);
}

/** Reads saved stats, dropping anything that is not a well-formed move. */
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
  const list: unknown[] = Array.isArray(record["moves"]) ? record["moves"] : [];
  const moves: SavedMove[] = [];
  for (const item of list) {
    if (typeof item !== "object" || item === null) continue;
    const entry = item as Record<string, unknown>;
    const accuracy = entry["accuracy"];
    const quality = entry["quality"];
    if (!isQuality(quality) || typeof accuracy !== "number" || !Number.isFinite(accuracy)) continue;
    moves.push({
      quality,
      accuracy: Math.max(0, Math.min(100, accuracy)),
      tier: isTier(entry["tier"]) ? entry["tier"] : tier,
    });
  }
  return { tier, moves: moves.slice(-MAX_SAVED_MOVES) };
}

export function serializeStats(stats: SavedStats): string {
  return JSON.stringify({ tier: stats.tier, moves: stats.moves.slice(-MAX_SAVED_MOVES) });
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

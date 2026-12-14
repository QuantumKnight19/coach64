import { describe, expect, it } from "vitest";

import { classifyMove, moveAccuracy, summarize, winPercent } from "@/lib/chess/quality";
import { isSacrifice, scanCca, uciToMove } from "@/lib/chess/tactics";
import { MOVES_TO_MASTER, getTier, tierProgress } from "@/lib/chess/tiers";

const grade = (winBefore: number, winAfter: number, extra = {}) =>
  classifyMove({ winBefore, winAfter, playedBest: false, sacrifice: false, ...extra });

describe("move quality", () => {
  it("labels a move by the winning chances it gives up", () => {
    expect(grade(60, 59)).toBe("best");
    expect(grade(60, 56)).toBe("good");
    expect(grade(60, 51)).toBe("inaccuracy");
    expect(grade(60, 42)).toBe("mistake");
    expect(grade(60, 20)).toBe("blunder");
  });

  it("calls the engine's first choice best even when the evaluation drifts", () => {
    expect(grade(60, 50, { playedBest: true })).toBe("best");
  });

  it("calls a sound sacrifice brilliant, but not in an already won game", () => {
    expect(grade(60, 62, { sacrifice: true })).toBe("brilliant");
    expect(grade(98, 98, { sacrifice: true })).toBe("best");
    expect(grade(60, 30, { sacrifice: true })).toBe("blunder");
  });

  it("scores an equal position as 50% and accuracy from 100 downward", () => {
    expect(winPercent(0)).toBe(50);
    expect(winPercent(300)).toBeGreaterThan(70);
    expect(moveAccuracy(0)).toBe(100);
    expect(moveAccuracy(40)).toBeLessThan(20);
  });

  it("summarizes a session", () => {
    const summary = summarize([
      { quality: "best", accuracy: 100 },
      { quality: "blunder", accuracy: 20 },
    ]);
    expect(summary.accuracy).toBe(60);
    expect(summary.counts.best).toBe(1);
    expect(summary.counts.blunder).toBe(1);
  });
});

describe("tier progress", () => {
  const tier = getTier("beginner");

  it("needs both enough moves and the target accuracy", () => {
    expect(tierProgress(tier, 0, 0).percent).toBe(0);
    expect(tierProgress(tier, MOVES_TO_MASTER, tier.targetAccuracy - 10).ready).toBe(false);
    expect(tierProgress(tier, MOVES_TO_MASTER - 1, 99).ready).toBe(false);
    const done = tierProgress(tier, MOVES_TO_MASTER, tier.targetAccuracy);
    expect(done.ready).toBe(true);
    expect(done.percent).toBe(100);
    expect(done.next?.id).toBe("intermediate");
  });
});

describe("checks, captures and attacks", () => {
  it("finds the forcing moves in a position", () => {
    // White can check with the bishop, take on e5 and f7, and Ng5 hits f7.
    const fen = "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 1";
    const scan = scanCca(fen);
    expect(scan.checks.map((m) => m.san)).toContain("Bxf7+");
    expect(scan.captures.map((m) => m.san)).toEqual(expect.arrayContaining(["Bxf7+", "Nxe5"]));
    expect(scan.attacks.map((m) => m.san)).not.toContain("Nxe5");
  });

  it("finds nothing forcing on the first move", () => {
    const scan = scanCca("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
    expect(scan.checks).toHaveLength(0);
    expect(scan.captures).toHaveLength(0);
  });

  it("recognizes a piece left to be taken as a sacrifice", () => {
    const fen = "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 1";
    const sac = uciToMove(fen, "c4f7");
    const quiet = uciToMove(fen, "e1g1");
    expect(sac && isSacrifice(sac)).toBe(true);
    expect(quiet && isSacrifice(quiet)).toBe(false);
  });
});

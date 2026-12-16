import { describe, expect, it } from "vitest";

import { Chess, validateFen } from "chess.js";

import { buildHint, reviewMove, type MoveReview } from "@/lib/chess/coach";
import type { Analysis } from "@/lib/chess/engine";
import { summarizeGame } from "@/lib/chess/game-review";
import { ENDGAME_PRESETS, OPENING_PRESETS } from "@/lib/chess/presets";
import {
  accuracyTrend,
  averageCpLoss,
  classifyMove,
  longestCleanStreak,
  moveAccuracy,
  summarize,
  winPercent,
} from "@/lib/chess/quality";
import { MAX_SAVED_MOVES, parseStats, serializeStats } from "@/lib/chess/stats-store";
import { BOARD_THEMES, DEFAULT_BOARD_THEME, parseBoardTheme } from "@/lib/chess/board-themes";
import { isSacrifice, pickMove, rankForcing, scanCca, uciToMove } from "@/lib/chess/tactics";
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

  it("calculates centipawn loss and the longest clean streak", () => {
    expect(averageCpLoss([{ cpLoss: 20 }, {}, { cpLoss: 80 }])).toBe(50);
    expect(
      longestCleanStreak([
        { quality: "best", accuracy: 100 },
        { quality: "good", accuracy: 95 },
        { quality: "mistake", accuracy: 40 },
        { quality: "brilliant", accuracy: 100 },
      ]),
    ).toBe(2);
    expect(averageCpLoss([])).toBeNull();
  });
});

describe("board themes", () => {
  it("accepts each palette and falls back for unknown values", () => {
    expect(BOARD_THEMES).toHaveLength(6);
    for (const theme of BOARD_THEMES) expect(parseBoardTheme(theme.id)).toBe(theme.id);
    expect(parseBoardTheme("unknown")).toBe(DEFAULT_BOARD_THEME);
    expect(parseBoardTheme(null)).toBe(DEFAULT_BOARD_THEME);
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

describe("pawn promotion", () => {
  const moves = new Chess("8/4P3/8/8/8/8/k7/4K3 w - - 0 1").moves({ verbose: true });

  it("asks for a piece before a pawn reaches the last rank", () => {
    expect(pickMove(moves, "e7", "e8")).toBe("promotion");
  });

  it("promotes to the chosen piece", () => {
    for (const piece of ["q", "r", "b", "n"] as const) {
      const move = pickMove(moves, "e7", "e8", piece);
      expect(move && move !== "promotion" ? move.promotion : null).toBe(piece);
    }
  });

  it("plays ordinary moves straight away and rejects illegal ones", () => {
    const king = pickMove(moves, "e1", "d1");
    expect(king && king !== "promotion" ? king.san : null).toBe("Kd1");
    expect(pickMove(moves, "e1", "e5")).toBeNull();
  });
});

describe("saved stats", () => {
  it("survive a save and reload", () => {
    const stats = {
      tier: "club" as const,
      moves: [
        {
          quality: "best" as const,
          accuracy: 100,
          tier: "club" as const,
          cpLoss: 0,
          san: "Nf3",
          fen: "start",
          better: "e4",
        },
        { quality: "blunder" as const, accuracy: 12.5, tier: "beginner" as const },
      ],
      games: [{ outcome: "loss" as const, mode: "test" as const, tier: "club" as const }],
    };
    expect(parseStats(serializeStats(stats))).toEqual(stats);
  });

  it("start empty when nothing usable is saved", () => {
    for (const raw of [null, "", "not json", "42", '{"moves":"x"}']) {
      expect(parseStats(raw)).toEqual({ tier: "beginner", moves: [], games: [] });
    }
  });

  it("drop damaged moves and keep the good ones", () => {
    const raw = JSON.stringify({
      tier: "nope",
      moves: [
        { quality: "good", accuracy: 90 },
        { quality: "great", accuracy: 90 },
        { quality: "best" },
        null,
      ],
    });
    expect(parseStats(raw)).toEqual({
      tier: "beginner",
      moves: [{ quality: "good", accuracy: 90, tier: "beginner" }],
      games: [],
    });
  });

  it("keep only the most recent moves", () => {
    const moves = Array.from({ length: MAX_SAVED_MOVES + 5 }, (_, i) => ({
      quality: "good" as const,
      accuracy: i % 100,
      tier: "beginner" as const,
    }));
    const back = parseStats(serializeStats({ tier: "beginner", moves, games: [] }));
    expect(back.moves).toHaveLength(MAX_SAVED_MOVES);
    expect(back.moves.at(-1)).toEqual(moves.at(-1));
  });

  it("chart accuracy as a rolling average", () => {
    const moves = [100, 50, 0, 100].map((accuracy) => ({ quality: "good" as const, accuracy }));
    expect(accuracyTrend(moves, 2)).toEqual([100, 75, 25, 50]);
  });
});

describe("Analysis Board presets", () => {
  it("are all legal positions", () => {
    for (const preset of [...OPENING_PRESETS, ...ENDGAME_PRESETS]) {
      expect(validateFen(preset.fen).ok, preset.name).toBe(true);
    }
  });

  it("include the Sicilian, Queen's Gambit and Ruy Lopez", () => {
    expect(OPENING_PRESETS.map((p) => p.name)).toEqual(
      expect.arrayContaining(["Sicilian Defense", "Queen's Gambit", "Ruy Lopez"]),
    );
  });
});

const analysisOf = (fen: string, cp: number, moves: string[]): Analysis => ({
  fen,
  cp,
  mate: null,
  terminal: null,
  lines: [{ moves, cp, mate: null, depth: 13 }],
});

describe("coach mode", () => {
  const italian = "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 1";

  it("warns before a move that loses a piece, naming the reply that wins it", () => {
    const fen = "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2";
    const move = uciToMove(fen, "f1a6");
    if (!move) throw new Error("Ba6 should be legal");
    const review = reviewMove({
      tier: "beginner",
      move,
      before: analysisOf(move.before, 30, ["g1f3"]),
      after: analysisOf(move.after, -350, ["b7a6"]),
    });
    expect(review.quality).toBe("blunder");
    expect(review.warning).toBe(
      "Hold on — if you move there, Black can win your bishop with bxa6. Want to rethink it?",
    );
    expect(review.threat).toEqual({ from: "b7", to: "a6", san: "bxa6" });
  });

  it("does not warn about a sound move", () => {
    const fen = "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2";
    const move = uciToMove(fen, "g1f3");
    if (!move) throw new Error("Nf3 should be legal");
    const review = reviewMove({
      tier: "beginner",
      move,
      before: analysisOf(move.before, 30, ["g1f3"]),
      after: analysisOf(move.after, 30, ["b8c6"]),
    });
    expect(review.warning).toBeNull();
    expect(review.threat).toBeNull();
  });

  it("builds a three-step hint: the piece, the square, then the likely reply", () => {
    const hint = buildHint("beginner", analysisOf(italian, 40, ["e1g1", "g8f6", "d2d3"]));
    expect(hint?.move).toEqual({ from: "e1", to: "g1", san: "O-O", promotion: null });
    expect(hint?.nudge).toContain("king on e1");
    expect(hint?.nudge).not.toContain("O-O");
    expect(hint?.target).toContain("O-O");
    expect(hint?.walkthrough).toContain("Black's most likely reply is Nf6");
  });

  it("has no hint when the game is over", () => {
    expect(
      buildHint("club", { fen: italian, cp: 0, mate: null, terminal: "draw", lines: [] }),
    ).toBeNull();
  });

  it("puts the engine's pick first among forcing moves", () => {
    const captures = scanCca(italian).captures;
    expect(rankForcing(captures, ["f3e5"])[0]?.san).toBe("Nxe5");
    expect(rankForcing(captures, ["c4f7"])[0]?.san).toBe("Bxf7+");
    expect(rankForcing(captures, ["c4f7"])).toHaveLength(captures.length);
  });
});

describe("post-game review", () => {
  const item = (ply: number, part: Partial<MoveReview>) => ({
    ply,
    review: {
      quality: "best",
      san: "e4",
      from: "e2",
      to: "e4",
      mover: "w",
      accuracy: 100,
      cpLoss: 0,
      explanation: "",
      tip: null,
      betterMove: null,
      fenBefore: "",
      problem: null,
      threat: null,
      warning: null,
      ...part,
    } satisfies MoveReview,
  });

  it("splits slips into missed tactics and key mistakes, worst first", () => {
    const summary = summarizeGame([
      item(0, {}),
      item(2, { quality: "mistake", accuracy: 50, problem: "hangs" }),
      item(4, { quality: "inaccuracy", accuracy: 70, problem: "missedCapture" }),
      item(6, { quality: "blunder", accuracy: 10, problem: "allowsMate" }),
      item(8, { quality: "inaccuracy", accuracy: 70, problem: "general" }),
    ]);
    expect(summary.moves).toBe(5);
    expect(summary.accuracy).toBe(60);
    expect(summary.missedTactics.map((entry) => entry.ply)).toEqual([4]);
    expect(summary.keyMistakes.map((entry) => entry.ply)).toEqual([6, 2]);
  });
});

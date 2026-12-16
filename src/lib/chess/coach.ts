import { Chess, type Color, type Move } from "chess.js";

import type { Analysis } from "./engine";
import {
  classifyMove,
  formatEval,
  moveAccuracy,
  winLoss,
  winPercent,
  type Quality, centipawnLoss } from "./quality";
import {
  PIECE_NAME,
  PIECE_VALUE,
  PROMOTION_PIECES,
  givesCheck,
  isSacrifice,
  material,
  moveLine,
  movePurpose,
  sanLine,
  threatsCreated,
  uciOf,
  uciToMove,
  type PromotionPiece,
} from "./tactics";
import type { TierId } from "./tiers";

export type Problem =
  | "allowsMate"
  | "missedMate"
  | "hangs"
  | "missedCapture"
  | "missedCheck"
  | "general";

export interface MoveReview {
  quality: Quality;
  san: string;
  from: string;
  to: string;
  mover: Color;
  accuracy: number;
  /** Centipawns the move gave up, capped (see `centipawnLoss`). */
  cpLoss: number;
  explanation: string;
  tip: string | null;
  /** The engine's first choice, when the played move was not it. */
  betterMove: { from: string; to: string; san: string } | null;
  /** The position the move was played from. */
  fenBefore: string;
  /** Why a weak move lost ground; null for sound moves. */
  problem: Problem | null;
  /** The opponent's punishing reply to a weak move, when there is one to point at. */
  threat: { from: string; to: string; san: string } | null;
  /** What the coach says before letting a weak move stand. */
  warning: string | null;
}

const TIPS: Record<Problem, Record<TierId, string | null>> = {
  allowsMate: {
    beginner: "Before every move, ask: can my king be checked next turn?",
    intermediate: "Scan your opponent's checks before you commit to a move.",
    club: "When lines open toward your king, count its escape squares first.",
    advanced: null,
  },
  missedMate: {
    beginner: "Look at every check first — checks can win the game.",
    intermediate: "Checks, captures, attacks: scan forcing moves in that order.",
    club: "Calculate forcing lines to the end before settling for a quiet move.",
    advanced: null,
  },
  hangs: {
    beginner: "Before you let go of a piece, check that all your pieces are protected.",
    intermediate: "Quick blunder check: what did this piece stop defending when it moved?",
    club: "Loose pieces drop off — count attackers and defenders on every contact square.",
    advanced: null,
  },
  missedCapture: {
    beginner: "Look at every capture before you move.",
    intermediate: "Compare captures by counting attackers and defenders.",
    club: "Resolve the forcing captures in your head before choosing a quiet move.",
    advanced: null,
  },
  missedCheck: {
    beginner: "Look at every check first — your opponent has to answer it.",
    intermediate: "Checks limit your opponent's replies, so calculate them first.",
    club: "Use forcing moves to gain time when the initiative is at stake.",
    advanced: null,
  },
  general: {
    beginner: "Ask yourself what your opponent wants to do next.",
    intermediate: "Find your least active piece and give it a better square.",
    club: "Compare two or three candidate moves before choosing.",
    advanced: null,
  },
};

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

export function reviewMove(input: {
  tier: TierId;
  move: Move;
  before: Analysis;
  after: Analysis;
}): MoveReview {
  const { tier, move, before, after } = input;
  const sign = move.color === "w" ? 1 : -1;
  const winBefore = winPercent(sign * before.cp);
  const winAfter = winPercent(sign * after.cp);
  const bestUci = before.lines[0]?.moves[0];
  const playedBest = bestUci === uciOf(move) || move.san.includes("#");
  const loss = winLoss({ winBefore, winAfter, playedBest });
  const sacrifice = isSacrifice(move);
  const quality = classifyMove({ winBefore, winAfter, playedBest, sacrifice });

  const best = playedBest ? null : uciToMove(move.before, bestUci);
  const bestLine = sanLine(move.before, before.lines[0]?.moves ?? [], tier === "advanced" ? 6 : 4);
  const replyMoves = after.lines[0]?.moves ?? [];
  const reply = uciToMove(move.after, replyMoves[0]);
  const replyLine = sanLine(move.after, replyMoves, tier === "advanced" ? 6 : 4);
  const evalShift = `The evaluation went from ${formatEval(before.cp, before.mate)} to ${formatEval(after.cp, after.mate)}.`;
  const detailed = tier === "club" || tier === "advanced";

  const base = {
    quality,
    san: move.san,
    from: move.from,
    to: move.to,
    mover: move.color,
    accuracy: moveAccuracy(loss),
    cpLoss: centipawnLoss(sign * before.cp, sign * after.cp, playedBest),
    fenBefore: move.before,
    betterMove: best ? { from: best.from, to: best.to, san: best.san } : null,
  };

  if (quality === "brilliant" || quality === "best" || quality === "good") {
    const purpose = movePurpose(move);
    let text: string;
    if (quality === "brilliant") {
      const piece = PIECE_NAME[move.piece];
      text = {
        beginner: `Wow — you offered your ${piece} on purpose, and it works! Your opponent can't take it without paying for it.`,
        intermediate: `A real sacrifice: ${move.san} offers the ${piece}, and the tactics work in your favor.`,
        club: `Sound sacrifice. After ${move.san} the main line runs ${replyLine.join(" ") || "in your favor"}.`,
        advanced: `Sound sacrifice (${formatEval(after.cp, after.mate)}). Main line: ${replyLine.join(" ") || "—"}.`,
      }[tier];
    } else if (quality === "best") {
      text = {
        beginner: `Nice! ${move.san} ${purpose}.`,
        intermediate: `Best move. ${move.san} ${purpose}.`,
        club: `The engine's first choice: ${move.san} ${purpose}.${replyLine.length ? ` Expected reply: ${replyLine.join(" ")}.` : ""}`,
        advanced: `Top engine move (${formatEval(after.cp, after.mate)}).${replyLine.length ? ` Line: ${replyLine.join(" ")}.` : ""}`,
      }[tier];
    } else {
      const better = best ? `${best.san}, which ${movePurpose(best)}` : null;
      text = {
        beginner: `A solid move — ${move.san} ${purpose}.${best ? ` ${best.san} was just a tiny bit better.` : ""}`,
        intermediate: `Good move: ${move.san} ${purpose}.${better ? ` The engine slightly prefers ${better}.` : ""}`,
        club: `Playable. ${move.san} ${purpose}, though the top choice was ${bestLine.join(" ") || "close"}.`,
        advanced: `Fine (${formatEval(after.cp, after.mate)}). First choice: ${bestLine.join(" ") || "—"}.`,
      }[tier];
    }
    return { ...base, explanation: text, tip: null, problem: null, threat: null, warning: null };
  }

  // A weaker move: find the most concrete reason it lost ground.
  const hadMate = before.mate !== null && before.mate !== 0 && sign * before.mate > 0;
  const facesMate = after.mate !== null && sign * after.mate < 0;
  const lostMaterial =
    reply?.captured !== undefined &&
    PIECE_VALUE[reply.captured] - (move.captured ? PIECE_VALUE[move.captured] : 0) >= 2;

  let problem: Problem = "general";
  let text: string;
  if (facesMate && after.mate !== null) {
    problem = "allowsMate";
    const n = Math.abs(after.mate);
    text = {
      beginner: `This lets your opponent force checkmate${n <= 1 ? " on the next move" : ` in ${plural(n, "move")}`}.`,
      intermediate: `This allows a forced mate in ${n}, starting with ${reply?.san ?? "a check"}.`,
      club: `Allows mate in ${n}: ${replyLine.join(" ")}.`,
      advanced: `Mate in ${n} after ${replyLine.join(" ")}.`,
    }[tier];
    if (best) text += ` ${best.san} was needed — it ${movePurpose(best)}.`;
  } else if (hadMate && best && before.mate !== null) {
    problem = "missedMate";
    const n = Math.abs(before.mate);
    text = {
      beginner: `You had a checkmate! ${best.san} wins the game${n <= 1 ? " on the spot" : ` in ${plural(n, "move")}`}.`,
      intermediate: `You missed a forced mate in ${n} starting with ${best.san}.`,
      club: `Missed mate in ${n}: ${bestLine.join(" ")}.`,
      advanced: `Missed mate in ${n}: ${bestLine.join(" ")}.`,
    }[tier];
  } else if (lostMaterial && reply?.captured) {
    problem = "hangs";
    const piece = PIECE_NAME[reply.captured];
    text = {
      beginner: `Your ${piece} on ${reply.to} can now be taken with ${reply.san}, and you lose material.`,
      intermediate: `This leaves your ${piece} on ${reply.to} hanging — ${reply.san} wins material.`,
      club: `Drops material: after ${replyLine.join(" ")} the ${piece} on ${reply.to} falls.`,
      advanced: `Loses material to ${replyLine.join(" ")}.`,
    }[tier];
    if (best) text += ` ${best.san} was safer — it ${movePurpose(best)}.`;
  } else if (best?.captured) {
    problem = "missedCapture";
    const piece = PIECE_NAME[best.captured];
    text = {
      beginner: `You could have taken the ${piece} on ${best.to} with ${best.san}.`,
      intermediate: `You missed ${best.san}, which ${movePurpose(best)}.`,
      club: `${best.san} was stronger: ${bestLine.join(" ")}.`,
      advanced: `Stronger: ${bestLine.join(" ")}.`,
    }[tier];
  } else if (best && givesCheck(best)) {
    problem = "missedCheck";
    text = {
      beginner: `${best.san} was a check that would have put your opponent under pressure.`,
      intermediate: `The forcing move ${best.san} was available and keeps the initiative.`,
      club: `${best.san} was more forcing: ${bestLine.join(" ")}.`,
      advanced: `More forcing: ${bestLine.join(" ")}.`,
    }[tier];
  } else if (best) {
    text = {
      beginner: `${best.san} was a better idea — it ${movePurpose(best)}.`,
      intermediate: `Stronger was ${best.san}, which ${movePurpose(best)}.`,
      club: `${best.san} was more accurate: ${bestLine.join(" ")}.`,
      advanced: `More accurate: ${bestLine.join(" ")}.`,
    }[tier];
  } else {
    text = "This move gives up some of your advantage.";
  }

  if (detailed) text += ` ${evalShift}`;

  const opponent = move.color === "w" ? "Black" : "White";
  const punished = problem === "allowsMate" || problem === "hangs" || problem === "general";
  const threat = reply && punished ? { from: reply.from, to: reply.to, san: reply.san } : null;
  let concern: string;
  if (problem === "allowsMate" && after.mate !== null) {
    const n = Math.abs(after.mate);
    concern = `if you play ${move.san}, ${opponent} can force checkmate ${n <= 1 ? "next move" : `in ${plural(n, "move")}`}${reply ? `, starting with ${reply.san}` : ""}.`;
  } else if (problem === "missedMate") {
    concern = `you have a forced checkmate here, and ${move.san} lets it slip.`;
  } else if (problem === "hangs" && reply?.captured) {
    concern = `if you move there, ${opponent} can win your ${PIECE_NAME[reply.captured]} with ${reply.san}.`;
  } else if (problem === "missedCapture") {
    concern = `${move.san} passes up a capture that wins material.`;
  } else if (problem === "missedCheck") {
    concern = `${move.san} passes up a strong check.`;
  } else if (reply) {
    concern = `after ${move.san}, ${opponent} has a strong answer in ${reply.san}.`;
  } else {
    concern = `${move.san} gives away a lot of your position.`;
  }
  return {
    ...base,
    explanation: text,
    tip: TIPS[problem][tier],
    problem,
    threat,
    warning: `Hold on — ${concern} Want to rethink it?`,
  };
}

export interface CoachHint {
  move: { from: string; to: string; san: string; promotion: PromotionPiece | null };
  /** The position after the suggested move. */
  fenAfter: string;
  /** Step 1: which piece to look at, and what to aim for. */
  nudge: string;
  /** Step 2: the exact move and why it works, in the tier's voice. */
  target: string;
  /** Step 3: said after the coach plays the move for the player. */
  walkthrough: string;
}

function nudgeFor(move: Move): { question: string; goal: string } {
  const threats = threatsCreated(move);
  if (move.san.includes("#")) return { question: "can it deliver checkmate?", goal: "finish the game" };
  if (move.isKingsideCastle() || move.isQueensideCastle()) {
    return { question: "is it safe in the middle of the board?", goal: "king safety" };
  }
  if (move.promotion) return { question: "how close is it to becoming a new piece?", goal: "promote the pawn" };
  if (move.captured) {
    return isSacrifice(move)
      ? { question: "is it worth giving it up for something bigger?", goal: "a tactic that wins more than it costs" }
      : { question: "is there something it can take?", goal: "win material" };
  }
  if (givesCheck(move)) {
    return threats.length > 0
      ? { question: "can it check the king and hit another piece at the same time?", goal: "a double attack" }
      : { question: "can it give a useful check?", goal: "force the king to react" };
  }
  if (threats.length >= 2) return { question: "can it attack two pieces at once?", goal: "a fork" };
  const threat = threats[0];
  if (threat) {
    return {
      question: `can it put pressure on the enemy ${PIECE_NAME[threat.piece]}?`,
      goal: "a threat your opponent has to answer",
    };
  }
  const homeRank = move.color === "w" ? "1" : "8";
  if ((move.piece === "n" || move.piece === "b") && move.from.endsWith(homeRank)) {
    return { question: "is it doing any work on its starting square?", goal: "get your pieces into play" };
  }
  if (move.piece === "p") return { question: "can it claim more space?", goal: "control of the center" };
  return { question: "can it find a more active square?", goal: "improve your least active piece" };
}

/** The three-step hint for the side to move, or null when the engine has no move to suggest. */
export function buildHint(tier: TierId, analysis: Analysis): CoachHint | null {
  const top = analysis.lines[0];
  if (!top) return null;
  const [best, reply, follow] = moveLine(analysis.fen, top.moves, 3);
  if (!best) return null;
  const piece = PIECE_NAME[best.piece];
  const purpose = movePurpose(best);
  const opponent = best.color === "w" ? "Black" : "White";
  const { question, goal } = nudgeFor(best);
  const line = sanLine(analysis.fen, top.moves, tier === "advanced" ? 6 : 4).join(" ");

  const target = {
    beginner: `Move your ${piece} from ${best.from} to ${best.to}. ${best.san} ${purpose}.`,
    intermediate: `Play ${best.san}: it ${purpose}.${reply ? ` If ${opponent} answers ${reply.san}, ${follow ? `you continue with ${follow.san}` : "you stay on top"}.` : ""}`,
    club: `Best is ${best.san} — it ${purpose}. Main line: ${line}.`,
    advanced: `${best.san} (${formatEval(analysis.cp, analysis.mate)}). Line: ${line}.`,
  }[tier];

  let walkthrough = `I played ${best.san} for you — it ${purpose}.`;
  if (reply) walkthrough += ` ${opponent}'s most likely reply is ${reply.san}, which ${movePurpose(reply)}.`;
  if (follow) {
    walkthrough +=
      tier === "club" || tier === "advanced"
        ? ` The main line then continues ${follow.san}, which ${movePurpose(follow)}.`
        : ` After that, a good follow-up for you is ${follow.san}.`;
  }

  const promotion = PROMOTION_PIECES.find((option) => option === best.promotion) ?? null;
  return {
    move: { from: best.from, to: best.to, san: best.san, promotion },
    fenAfter: best.after,
    nudge: `Look at your ${piece} on ${best.from} — ${question} The goal: ${goal}.`,
    target,
    walkthrough,
  };
}

export interface PositionBrief {
  verdict: string;
  summary: string;
  hint: string | null;
}

function phaseHint(fen: string): string | null {
  const chess = new Chess(fen);
  const pieces = chess
    .board()
    .flat()
    .filter((cell) => cell !== null && cell.type !== "k" && cell.type !== "p")
    .map((cell) => cell?.type);
  if (pieces.length === 0) {
    return "King and pawn endings are decided by king activity: march your king forward and fight for the opposition.";
  }
  if (pieces.every((type) => type === "r")) {
    return "Rook endgame rule of thumb: keep your rook active, put it behind passed pawns, and cut the enemy king off along a file or rank.";
  }
  if (!pieces.includes("q") && pieces.length <= 6) {
    return "With the queens off, your king is a fighting piece — bring it toward the center.";
  }
  if (Number(fen.split(" ")[5] ?? 1) <= 10 && pieces.length >= 12) {
    return "Opening priorities: fight for the center, develop knights and bishops, and castle early.";
  }
  return null;
}

/** Plain-language read of a position for the Analysis Board. */
export function explainPosition(tier: TierId, analysis: Analysis): PositionBrief {
  const chess = new Chess(analysis.fen);
  const toMove = chess.turn() === "w" ? "White" : "Black";
  if (analysis.terminal === "checkmate") {
    return {
      verdict: `Checkmate — ${toMove === "White" ? "Black" : "White"} wins`,
      summary: "The king is in check and has no legal way out.",
      hint: null,
    };
  }
  if (analysis.terminal === "draw") {
    return { verdict: "Draw", summary: "Neither side can win from here.", hint: null };
  }

  const win = winPercent(analysis.cp);
  const side = win >= 50 ? "White" : "Black";
  const edge = Math.abs(win - 50);
  let verdict = "The position is balanced";
  if (analysis.mate !== null) verdict = `${side} has a forced mate in ${Math.abs(analysis.mate)}`;
  else if (edge >= 30) verdict = `${side} is winning`;
  else if (edge >= 15) verdict = `${side} is clearly better`;
  else if (edge >= 6) verdict = `${side} is slightly better`;

  const { white, black } = material(analysis.fen);
  const lead = white - black;
  const materialText =
    lead === 0
      ? "Material is level."
      : `${lead > 0 ? "White" : "Black"} is up ${plural(Math.abs(lead), "point")} of material.`;

  const top = analysis.lines[0];
  const best = uciToMove(analysis.fen, top?.moves[0]);
  const line = sanLine(analysis.fen, top?.moves ?? [], tier === "advanced" ? 8 : 5);
  let plan = "";
  if (best) {
    plan = {
      beginner: ` ${toMove} to move: the strongest move is ${best.san}, which ${movePurpose(best)}.`,
      intermediate: ` ${toMove} to move: best is ${best.san}, which ${movePurpose(best)}.`,
      club: ` ${toMove} to move: best is ${best.san} — it ${movePurpose(best)}. Main line: ${line.join(" ")}.`,
      advanced: ` ${toMove} to move (${formatEval(analysis.cp, analysis.mate)}): ${line.join(" ")}.`,
    }[tier];
  }
  return { verdict, summary: materialText + plan, hint: phaseHint(analysis.fen) };
}

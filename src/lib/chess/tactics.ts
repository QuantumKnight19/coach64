import { Chess, type Color, type Move, type PieceSymbol, type Square } from "chess.js";

export const PIECE_VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
export const PIECE_NAME: Record<PieceSymbol, string> = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};

export function uciOf(move: Move): string {
  return move.from + move.to + (move.promotion ?? "");
}

export type PromotionPiece = "q" | "r" | "b" | "n";
export const PROMOTION_PIECES: readonly PromotionPiece[] = ["q", "r", "b", "n"];

/**
 * The legal move between two squares. A pawn reaching the last rank needs a
 * piece choice first: without one the answer is "promotion".
 */
export function pickMove(
  moves: readonly Move[],
  from: string,
  to: string,
  promotion?: PromotionPiece,
): Move | "promotion" | null {
  const options = moves.filter((move) => move.from === from && move.to === to);
  const first = options[0];
  if (!first) return null;
  if (!first.promotion) return first;
  if (!promotion) return "promotion";
  return options.find((move) => move.promotion === promotion) ?? null;
}

/** The legal move a UCI string names in a position, or null. */
export function uciToMove(fen: string, uci: string | undefined): Move | null {
  if (!uci) return null;
  return new Chess(fen).moves({ verbose: true }).find((move) => uciOf(move) === uci) ?? null;
}

/** Replays UCI moves from a position, stopping at the first one that is not legal. */
export function moveLine(fen: string, moves: readonly string[], max = 6): Move[] {
  const chess = new Chess(fen);
  const out: Move[] = [];
  for (const uci of moves.slice(0, max)) {
    const move = chess.moves({ verbose: true }).find((m) => uciOf(m) === uci);
    if (!move) break;
    chess.move(move.san);
    out.push(move);
  }
  return out;
}

/** Replays UCI moves from a position and returns them in standard notation. */
export function sanLine(fen: string, moves: readonly string[], max = 6): string[] {
  return moveLine(fen, moves, max).map((move) => move.san);
}

export function givesCheck(move: Move): boolean {
  return move.san.includes("+") || move.san.includes("#");
}

export interface Target {
  square: Square;
  piece: PieceSymbol;
}

/** Enemy pieces the moved piece attacks that are worth more than it or unprotected. */
export function threatsCreated(move: Move): Target[] {
  const after = new Chess(move.after);
  const enemy: Color = move.color === "w" ? "b" : "w";
  const mover = move.promotion ?? move.piece;
  const targets: Target[] = [];
  for (const row of after.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== enemy || cell.type === "k") continue;
      if (!after.attackers(cell.square, move.color).includes(move.to)) continue;
      const unprotected = after.attackers(cell.square, enemy).length === 0;
      if (PIECE_VALUE[cell.type] > PIECE_VALUE[mover] || unprotected) {
        targets.push({ square: cell.square, piece: cell.type });
      }
    }
  }
  return targets.sort((a, b) => PIECE_VALUE[b.piece] - PIECE_VALUE[a.piece]);
}

export interface CcaScan {
  checks: Move[];
  captures: Move[];
  attacks: Move[];
}

/** Checks, captures and attacks available to the side to move. */
export function scanCca(fen: string): CcaScan {
  const scan: CcaScan = { checks: [], captures: [], attacks: [] };
  for (const move of new Chess(fen).moves({ verbose: true })) {
    const check = givesCheck(move);
    if (check) scan.checks.push(move);
    if (move.captured) scan.captures.push(move);
    if (!check && !move.captured && threatsCreated(move).length > 0) scan.attacks.push(move);
  }
  scan.captures.sort((a, b) => PIECE_VALUE[b.captured ?? "p"] - PIECE_VALUE[a.captured ?? "p"]);
  return scan;
}

export type CcaKind = keyof CcaScan;

/**
 * Orders forcing moves strongest first: checkmates, then the engine's own
 * picks, then safe material gains; moves that lose the piece come last.
 */
export function rankForcing(moves: readonly Move[], engineUcis: readonly string[] = []): Move[] {
  const score = (move: Move) => {
    const pick = engineUcis.indexOf(uciOf(move));
    const engine = pick >= 0 ? 1000 - pick * 100 : 0;
    const mate = move.san.includes("#") ? 5000 : 0;
    const gain = move.captured ? PIECE_VALUE[move.captured] : 0;
    const risk = isSacrifice(move) ? PIECE_VALUE[move.piece] : 0;
    const threat = threatsCreated(move)[0];
    return mate + engine + (gain - risk) * 10 + (threat ? PIECE_VALUE[threat.piece] : 0);
  };
  return moves
    .map((move, index) => ({ move, index, value: score(move) }))
    .sort((a, b) => b.value - a.value || a.index - b.index)
    .map((entry) => entry.move);
}

/** True when the move leaves a piece where the opponent can win it. */
export function isSacrifice(move: Move): boolean {
  if (move.piece === "k" || move.piece === "p" || move.promotion) return false;
  const moved = PIECE_VALUE[move.piece];
  const gained = move.captured ? PIECE_VALUE[move.captured] : 0;
  if (gained >= moved) return false;
  const after = new Chess(move.after);
  const takers = after.moves({ verbose: true }).filter((reply) => reply.to === move.to);
  if (takers.length === 0) return false;
  const defended = after.attackers(move.to, move.color).length > 0;
  return !defended || takers.some((reply) => PIECE_VALUE[reply.piece] < moved);
}

export function material(fen: string): { white: number; black: number } {
  const total = { white: 0, black: 0 };
  for (const row of new Chess(fen).board()) {
    for (const cell of row) {
      if (!cell || cell.type === "k") continue;
      if (cell.color === "w") total.white += PIECE_VALUE[cell.type];
      else total.black += PIECE_VALUE[cell.type];
    }
  }
  return total;
}

const CENTER: readonly string[] = ["d4", "e4", "d5", "e5"];

/** What a move does, as a clause that follows the move's name ("Nf3 ..."). */
export function movePurpose(move: Move): string {
  if (move.san.includes("#")) return "delivers checkmate";
  if (move.isKingsideCastle() || move.isQueensideCastle()) {
    return "tucks the king into safety and brings a rook into play";
  }
  if (move.promotion) return `promotes the pawn to a ${PIECE_NAME[move.promotion]}`;
  if (move.captured) {
    const name = PIECE_NAME[move.captured];
    if (isSacrifice(move)) return `gives up the ${PIECE_NAME[move.piece]} for the ${name} on ${move.to}`;
    return PIECE_VALUE[move.captured] > PIECE_VALUE[move.piece]
      ? `wins the ${name} on ${move.to}`
      : `captures the ${name} on ${move.to}`;
  }
  if (givesCheck(move)) return "gives check and forces a reply";
  const threat = threatsCreated(move)[0];
  if (threat) return `attacks the ${PIECE_NAME[threat.piece]} on ${threat.square}`;
  const moveNumber = Number(move.before.split(" ")[5] ?? 1);
  const homeRank = move.color === "w" ? "1" : "8";
  if ((move.piece === "n" || move.piece === "b") && move.from.endsWith(homeRank) && moveNumber <= 14) {
    return "develops a piece toward the center";
  }
  if (move.piece === "p" && CENTER.includes(move.to)) return "claims space in the center";
  if (move.piece === "r") return "brings the rook to a more active file";
  if (move.piece === "k") return "improves the king";
  if (move.piece === "p") return "gains space with the pawn";
  return `improves the ${PIECE_NAME[move.piece]}`;
}

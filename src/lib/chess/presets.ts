export interface Preset {
  name: string;
  fen: string;
}

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export const OPENING_PRESETS: readonly Preset[] = [
  { name: "Starting position", fen: START_FEN },
  { name: "Sicilian Defense", fen: "rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2" },
  { name: "Sicilian Najdorf", fen: "rnbqkb1r/1p2pppp/p2p1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R w KQkq - 0 6" },
  { name: "French Defense", fen: "rnbqkbnr/ppp2ppp/4p3/3p4/3PP3/8/PPP2PPP/RNBQKBNR w KQkq - 0 3" },
  { name: "Caro-Kann Defense", fen: "rnbqkbnr/pp2pppp/2p5/3p4/3PP3/8/PPP2PPP/RNBQKBNR w KQkq - 0 3" },
  { name: "Scandinavian Defense", fen: "rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2" },
  { name: "Ruy Lopez", fen: "r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3" },
  { name: "Italian Game", fen: "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3" },
  { name: "King's Gambit", fen: "rnbqkbnr/pppp1ppp/8/4p3/4PP2/8/PPPP2PP/RNBQKBNR b KQkq - 0 2" },
  { name: "Queen's Gambit", fen: "rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq - 0 2" },
  { name: "Slav Defense", fen: "rnbqkbnr/pp2pppp/2p5/3p4/2PP4/8/PP2PPPP/RNBQKBNR w KQkq - 0 3" },
  { name: "London System", fen: "rnbqkb1r/ppp1pppp/5n2/3p4/3P1B2/5N2/PPP1PPPP/RN1QKB1R b KQkq - 3 3" },
  { name: "King's Indian Defense", fen: "rnbqk2r/ppp1ppbp/3p1np1/8/2PPP3/2N5/PP3PPP/R1BQKBNR w KQkq - 0 5" },
  { name: "Nimzo-Indian Defense", fen: "rnbqk2r/pppp1ppp/4pn2/8/1bPP4/2N5/PP2PPPP/R1BQKBNR w KQkq - 2 4" },
  { name: "English Opening", fen: "rnbqkbnr/pppp1ppp/8/4p3/2P5/8/PP1PPPPP/RNBQKBNR w KQkq - 0 2" },
];

export const TACTIC_PRESETS: readonly Preset[] = [
  { name: "Scholar's mate threat", fen: "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3" },
  { name: "Légal's trap", fen: "rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5" },
  { name: "Fried Liver attack", fen: "r1bqkb1r/ppp2ppp/2n5/3np1N1/2B5/8/PPPP1PPP/RNBQK2R w KQkq - 0 6" },
  { name: "Knight fork", fen: "r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1" },
  { name: "Smothered mate", fen: "6rk/6pp/8/6N1/8/8/8/7K w - - 0 1" },
  { name: "Back-rank puzzle", fen: "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1" },
];

export const ENDGAME_PRESETS: readonly Preset[] = [
  { name: "Lucena rook endgame", fen: "1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1" },
  { name: "Philidor defence", fen: "4k3/7R/r7/4PK2/8/8/8/8 b - - 0 1" },
  { name: "King and pawn", fen: "8/8/8/4k3/8/4K3/4P3/8 w - - 0 1" },
  { name: "Opposition", fen: "8/8/4k3/8/4K3/4P3/8/8 w - - 0 1" },
  { name: "Queen checkmate", fen: "8/8/8/4k3/8/8/3Q4/4K3 w - - 0 1" },
  { name: "Rook checkmate", fen: "8/8/8/4k3/8/8/8/R3K3 w - - 0 1" },
  { name: "Two bishops checkmate", fen: "8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1" },
];

export const PRESET_GROUPS = [
  { label: "Openings", presets: OPENING_PRESETS },
  { label: "Tactics & puzzles", presets: TACTIC_PRESETS },
  { label: "Endgames", presets: ENDGAME_PRESETS },
] as const;

/** The position the analysis board opens with. */
export const DEFAULT_ANALYSIS_FEN = START_FEN;

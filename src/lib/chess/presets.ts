export interface Preset {
  name: string;
  fen: string;
}

export const OPENING_PRESETS: readonly Preset[] = [
  { name: "Sicilian Defense", fen: "rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2" },
  { name: "Queen's Gambit", fen: "rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq - 0 2" },
  { name: "Ruy Lopez", fen: "r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3" },
  { name: "Italian Game", fen: "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3" },
];

export const ENDGAME_PRESETS: readonly Preset[] = [
  { name: "Lucena rook endgame", fen: "1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1" },
  { name: "Philidor defence", fen: "4k3/7R/r7/4PK2/8/8/8/8 b - - 0 1" },
  { name: "King and pawn", fen: "8/8/8/4k3/8/4K3/4P3/8 w - - 0 1" },
  { name: "Back-rank puzzle", fen: "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1" },
];

export const PRESET_GROUPS = [
  { label: "Openings", presets: OPENING_PRESETS },
  { label: "Endgames & puzzles", presets: ENDGAME_PRESETS },
] as const;

/** The position the lab opens with. */
export const DEFAULT_LAB_FEN = "1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1";

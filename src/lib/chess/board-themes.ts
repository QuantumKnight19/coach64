/** Board colour sets; the colours themselves are `[data-board-theme="…"]` rules in `src/styles.css`. */
export const BOARD_THEMES = [
  { id: "sky", name: "Sky" },
  { id: "classic", name: "Classic wood" },
  { id: "green", name: "Tournament green" },
  { id: "coral", name: "Coral" },
  { id: "grape", name: "Grape" },
  { id: "mint", name: "Mint" },
] as const;

export type BoardThemeId = (typeof BOARD_THEMES)[number]["id"];

export const DEFAULT_BOARD_THEME: BoardThemeId = "sky";
export const BOARD_THEME_KEY = "coach64.board.v1";

export function parseBoardTheme(raw: string | null): BoardThemeId {
  return BOARD_THEMES.find((theme) => theme.id === raw)?.id ?? DEFAULT_BOARD_THEME;
}

/** Browser storage can be missing; the choice then lasts for the visit only. */
export function loadBoardTheme(): BoardThemeId {
  try {
    return parseBoardTheme(window.localStorage.getItem(BOARD_THEME_KEY));
  } catch {
    return DEFAULT_BOARD_THEME;
  }
}

export function saveBoardTheme(id: BoardThemeId): void {
  try {
    window.localStorage.setItem(BOARD_THEME_KEY, id);
  } catch {
    // Nothing to do: the choice stays in memory.
  }
}

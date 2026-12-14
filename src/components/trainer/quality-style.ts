import type { Quality } from "@/lib/chess/quality";

/** Static class names per move quality, so Tailwind can see them. */
export const QUALITY_STYLE: Record<Quality, { badge: string; dot: string; bar: string; text: string }> = {
  brilliant: {
    badge: "bg-q-brilliant text-primary-foreground",
    dot: "bg-q-brilliant",
    bar: "bg-q-brilliant",
    text: "text-q-brilliant",
  },
  best: { badge: "bg-q-best text-primary-foreground", dot: "bg-q-best", bar: "bg-q-best", text: "text-q-best" },
  good: { badge: "bg-q-good text-primary-foreground", dot: "bg-q-good", bar: "bg-q-good", text: "text-q-good" },
  inaccuracy: {
    badge: "bg-q-inaccuracy text-foreground",
    dot: "bg-q-inaccuracy",
    bar: "bg-q-inaccuracy",
    text: "text-q-inaccuracy",
  },
  mistake: {
    badge: "bg-q-mistake text-primary-foreground",
    dot: "bg-q-mistake",
    bar: "bg-q-mistake",
    text: "text-q-mistake",
  },
  blunder: {
    badge: "bg-q-blunder text-primary-foreground",
    dot: "bg-q-blunder",
    bar: "bg-q-blunder",
    text: "text-q-blunder",
  },
};

export const QUALITY_SYMBOL: Record<Quality, string> = {
  brilliant: "!!",
  best: "★",
  good: "✓",
  inaccuracy: "?!",
  mistake: "?",
  blunder: "??",
};

/** Reads a color token so it can be handed to the board's SVG arrows. */
export function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

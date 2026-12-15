import { Crosshair, RotateCcw, ShieldAlert } from "lucide-react";

import type { MoveReview } from "@/lib/chess/coach";

export function CoachWarning({
  warning,
  threatShown,
  onToggleThreat,
  onRethink,
  onPlayAnyway,
}: {
  warning: MoveReview;
  threatShown: boolean;
  onToggleThreat: () => void;
  onRethink: () => void;
  onPlayAnyway: () => void;
}) {
  return (
    <section
      role="alertdialog"
      aria-label="Coach warning"
      className="animate-rise rounded-[var(--radius-xl)] border border-amber bg-amber-soft p-5 shadow-card"
    >
      <h2 className="flex items-center gap-2 text-xs font-bold tracking-widest uppercase">
        <ShieldAlert className="size-4 shrink-0 text-amber" />
        Coach warning
      </h2>
      <p data-testid="warning-text" className="mt-3 text-[15px] leading-relaxed font-medium">
        {warning.warning}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          autoFocus
          onClick={onRethink}
          className="inline-flex items-center gap-2 rounded-full bg-brand px-4 py-2 text-sm font-bold text-primary-foreground shadow-glow transition-transform hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden"
        >
          <RotateCcw className="size-4" />
          Rethink it
        </button>
        {warning.threat ? (
          <button
            type="button"
            aria-pressed={threatShown}
            onClick={onToggleThreat}
            className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold transition-colors hover:border-amber focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden aria-pressed:border-amber"
          >
            <Crosshair className="size-4 text-destructive" />
            {threatShown ? "Hide the threat" : "Show the threat"}
          </button>
        ) : null}
        <button
          type="button"
          onClick={onPlayAnyway}
          className="inline-flex items-center rounded-full px-3 py-2 text-sm font-semibold text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden"
        >
          Play it anyway
        </button>
      </div>
    </section>
  );
}

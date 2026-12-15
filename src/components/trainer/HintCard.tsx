import { Footprints, Lightbulb } from "lucide-react";

import type { CoachHint } from "@/lib/chess/coach";

const STEPS = ["Nudge", "Target", "Play & explain"] as const;
const NEXT = ["Step-by-step hint", "Next hint: show the square", "Play it and explain"] as const;

export function HintCard({
  hint,
  level,
  walkthrough,
  active,
  onNext,
}: {
  /** The hint for the position on the board, or null while the coach is still reading it. */
  hint: CoachHint | null;
  /** How many steps have been revealed for this position: 0, 1 or 2. */
  level: 0 | 1 | 2;
  /** What the coach said after playing the move, while it still applies. */
  walkthrough: string | null;
  active: boolean;
  onNext: () => void;
}) {
  const reached = walkthrough && level === 0 ? 3 : level;
  return (
    <section className="card-surface p-5" aria-live="polite">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h2 className="flex items-center gap-2 text-xs font-bold tracking-widest text-muted-foreground uppercase">
          <Footprints className="size-4 shrink-0 text-primary" />
          <span className="truncate">Step-by-step hint</span>
        </h2>
        <ol className="flex gap-1" aria-label="Hint steps">
          {STEPS.map((step, index) => (
            <li
              key={step}
              aria-label={step}
              aria-current={reached === index + 1 ? "step" : undefined}
              className={`h-1.5 w-6 rounded-full transition-colors ${
                reached > index ? "bg-emerald" : "bg-input"
              }`}
            />
          ))}
        </ol>
      </div>

      {level >= 1 && hint ? (
        <div key={level} className="mt-3 animate-rise">
          <p className="text-[11px] font-bold tracking-widest text-emerald uppercase">
            {level}. {STEPS[level - 1]}
          </p>
          <p data-testid="hint-text" className="mt-1 text-[15px] leading-relaxed">
            {level === 1 ? hint.nudge : hint.target}
          </p>
        </div>
      ) : walkthrough ? (
        <div className="mt-3 animate-rise">
          <p className="text-[11px] font-bold tracking-widest text-emerald uppercase">3. {STEPS[2]}</p>
          <p data-testid="hint-text" className="mt-1 text-[15px] leading-relaxed">
            {walkthrough}
          </p>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          Stuck? Ask for a nudge first, then the exact square, and only then let me play it.
        </p>
      )}

      <button
        type="button"
        onClick={onNext}
        disabled={!active || !hint}
        className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold transition-colors hover:border-emerald hover:bg-emerald-soft focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden disabled:opacity-50"
      >
        <Lightbulb className="size-4 text-emerald" />
        {active && !hint ? "Reading the position…" : NEXT[level]}
      </button>
    </section>
  );
}

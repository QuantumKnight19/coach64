import { CircleAlert, Eye, Lightbulb, LoaderCircle, RotateCcw, Trophy } from "lucide-react";

import type { TrainerGame } from "@/hooks/use-trainer-game";
import { QUALITY_LABEL } from "@/lib/chess/quality";
import type { Tier } from "@/lib/chess/tiers";

import { QUALITY_STYLE, QUALITY_SYMBOL } from "./quality-style";

const WEAK = new Set(["inaccuracy", "mistake", "blunder"]);

export function CoachCard({
  game,
  tier,
  versusCoach,
  onRetryWithHint,
}: {
  game: TrainerGame;
  tier: Tier;
  versusCoach: boolean;
  onRetryWithHint: () => void;
}) {
  const review = game.review;
  const weak = review !== null && WEAK.has(review.quality);

  return (
    <section className="card-surface p-5" aria-live="polite">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xs font-bold tracking-widest text-muted-foreground uppercase">Coach</h2>
        <span className="rounded-full bg-indigo-soft px-2.5 py-1 text-[11px] font-semibold text-accent-foreground">
          {tier.name} tips
        </span>
      </div>

      {game.engineError ? (
        <p className="mt-4 flex gap-2 rounded-xl bg-muted p-3 text-sm">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
          <span>{game.engineError}. Start a new game to try again.</span>
        </p>
      ) : null}

      {game.result ? (
        <p className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-soft p-3 text-sm font-semibold">
          <Trophy className="size-4 shrink-0 text-emerald" />
          {game.result}
        </p>
      ) : null}

      {review ? (
        <div key={`${review.san}-${game.plies.length}`} className="mt-4 animate-rise">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              data-testid="quality-badge"
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold ${QUALITY_STYLE[review.quality].badge}`}
            >
              <span className="font-mono text-xs">{QUALITY_SYMBOL[review.quality]}</span>
              {QUALITY_LABEL[review.quality]}
            </span>
            <span className="font-mono text-lg font-semibold">{review.san}</span>
          </div>
          <p data-testid="coach-advice" className="mt-3 text-[15px] leading-relaxed">
            {review.explanation}
          </p>
          {review.tip ? (
            <p className="mt-3 flex gap-2 rounded-xl bg-sky-soft p-3 text-sm leading-relaxed">
              <Lightbulb className="mt-0.5 size-4 shrink-0 text-sky" />
              <span>{review.tip}</span>
            </p>
          ) : null}
          {weak && game.canUndo ? (
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={game.undo}
                className="inline-flex items-center gap-2 rounded-full bg-brand px-4 py-2 text-sm font-bold text-primary-foreground shadow-glow transition-transform hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden"
              >
                <RotateCcw className="size-4" />
                Retry this move
              </button>
              {review.betterMove ? (
                <button
                  type="button"
                  onClick={onRetryWithHint}
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold transition-colors hover:border-emerald hover:bg-emerald-soft focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden"
                >
                  <Eye className="size-4 text-emerald" />
                  Retry with a hint
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">
          {versusCoach
            ? "Make a move. I'll grade it, explain why it worked or what it missed, and let you retry any slip."
            : "Move pieces for either side. Every move gets a grade and an explanation."}
        </p>
      )}

      {game.status === "grading" || game.status === "thinking" ? (
        <p className="mt-4 flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin text-primary" />
          {game.status === "grading" ? "Checking your move…" : "Coach is thinking…"}
        </p>
      ) : null}
    </section>
  );
}

import { RotateCcw } from "lucide-react";

import { QUALITIES, QUALITY_LABEL, summarize, type GradedMove } from "@/lib/chess/quality";
import { MOVES_TO_MASTER, tierProgress, type Tier } from "@/lib/chess/tiers";

import { QUALITY_STYLE } from "./quality-style";

export function StatsPanel({
  moves,
  tier,
  onReset,
}: {
  moves: GradedMove[];
  tier: Tier;
  onReset: () => void;
}) {
  const summary = summarize(moves);
  const progress = tierProgress(tier, summary.moves, summary.accuracy);
  const accuracy = Math.round(summary.accuracy);
  const most = Math.max(1, ...QUALITIES.map((q) => summary.counts[q]));

  return (
    <div className="grid animate-rise gap-5 lg:grid-cols-3">
      <section className="card-surface flex flex-col items-center p-6 text-center">
        <h2 className="self-start text-xs font-bold tracking-widest text-muted-foreground uppercase">
          Accuracy
        </h2>
        <div
          className="mt-5 grid size-44 place-items-center rounded-full transition-all duration-700"
          style={{
            background: `conic-gradient(var(--primary) ${accuracy}%, var(--muted) 0)`,
          }}
        >
          <div className="grid size-36 place-items-center rounded-full bg-card">
            <div>
              <p data-testid="accuracy" className="text-brand text-5xl font-extrabold tabular-nums">
                {summary.moves ? `${accuracy}%` : "—"}
              </p>
              <p className="mt-1 text-xs font-medium text-muted-foreground">
                {summary.moves} graded move{summary.moves === 1 ? "" : "s"}
              </p>
            </div>
          </div>
        </div>
        <p className="mt-5 text-sm text-muted-foreground">
          {summary.moves
            ? "Every move you play against the coach counts, including ones you retried."
            : "Play a few moves against the coach to see your accuracy here."}
        </p>
      </section>

      <section className="card-surface p-6">
        <h2 className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
          Move quality
        </h2>
        <ul className="mt-5 space-y-3.5">
          {QUALITIES.map((quality) => {
            const count = summary.counts[quality];
            return (
              <li key={quality} className="grid grid-cols-[6.5rem_minmax(0,1fr)_2rem] items-center gap-3">
                <span className="text-sm font-semibold">{QUALITY_LABEL[quality]}</span>
                <span className="h-2.5 overflow-hidden rounded-full bg-muted">
                  <span
                    className={`block h-full rounded-full transition-[width] duration-700 ease-out ${QUALITY_STYLE[quality].bar}`}
                    style={{ width: `${(count / most) * 100}%` }}
                  />
                </span>
                <span data-testid={`count-${quality}`} className="text-right font-mono text-sm font-bold tabular-nums">
                  {count}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card-surface flex flex-col p-6">
        <h2 className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
          Tier progress
        </h2>
        <p className="mt-5 text-2xl font-extrabold">{tier.name}</p>
        <p className="font-mono text-sm text-muted-foreground">{tier.range}</p>
        <div className="mt-5 h-3 overflow-hidden rounded-full bg-muted">
          <div
            className="bg-brand h-full rounded-full transition-[width] duration-700 ease-out"
            style={{ width: `${progress.percent}%` }}
          />
        </div>
        <p className="mt-2 flex justify-between text-xs font-semibold text-muted-foreground">
          <span>{progress.percent}% of the way</span>
          <span>{progress.next ? `Next: ${progress.next.name}` : "Top tier"}</span>
        </p>
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
          {progress.ready
            ? progress.next
              ? `You're holding ${accuracy}% — try the ${progress.next.name} tier for a tougher coach.`
              : `You're holding ${accuracy}% at the top tier. Keep it up!`
            : `Hold ${tier.targetAccuracy}% accuracy over ${MOVES_TO_MASTER} graded moves at this tier${
                progress.movesLeft ? ` — ${progress.movesLeft} to go` : ""
              }.`}
        </p>
        <button
          type="button"
          onClick={onReset}
          disabled={summary.moves === 0}
          className="mt-6 inline-flex items-center justify-center gap-2 self-start rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold transition-colors hover:border-primary hover:bg-indigo-soft focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden disabled:opacity-50"
        >
          <RotateCcw className="size-4" />
          Reset session
        </button>
      </section>
    </div>
  );
}

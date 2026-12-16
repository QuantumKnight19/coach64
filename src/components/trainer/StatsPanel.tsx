import { RotateCcw } from "lucide-react";
import { useState } from "react";

import {
  QUALITY_LABEL,
  accuracyTrend,
  averageCpLoss,
  longestCleanStreak,
  summarize,
} from "@/lib/chess/quality";
import type { SavedGame, SavedMove } from "@/lib/chess/stats-store";
import { MOVES_TO_MASTER, tierProgress, type Tier } from "@/lib/chess/tiers";

import { QUALITY_STYLE } from "./quality-style";

const TREND_MOVES = 60;

function AccuracyTrend({ moves }: { moves: SavedMove[] }) {
  const trend = accuracyTrend(moves).slice(-TREND_MOVES);
  const latest = trend.at(-1);
  if (trend.length < 2 || latest === undefined) {
    return (
      <p className="mt-4 text-sm text-muted-foreground">
        Your accuracy over time shows up here after a couple of graded moves.
      </p>
    );
  }
  const step = 100 / (trend.length - 1);
  const line = trend.map(
    (value, index) => `${(index * step).toFixed(2)},${(40 - value * 0.4).toFixed(2)}`,
  );
  return (
    <div className="mt-4">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
        <div className="flex flex-col justify-between font-mono text-[11px] text-muted-foreground">
          <span>100</span>
          <span>50</span>
          <span>0</span>
        </div>
        <svg
          data-testid="accuracy-trend"
          viewBox="0 0 100 40"
          preserveAspectRatio="none"
          role="img"
          aria-label={`Accuracy trend, now ${Math.round(latest)}%`}
          className="h-28 w-full overflow-visible rounded-lg bg-muted"
        >
          <line
            x1="0"
            y1="20"
            x2="100"
            y2="20"
            stroke="var(--border)"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
          <polygon
            points={`0,40 ${line.join(" ")} 100,40`}
            fill="var(--primary)"
            fillOpacity="0.12"
          />
          <polyline
            points={line.join(" ")}
            fill="none"
            stroke="var(--primary)"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>
      <p className="mt-2 flex justify-between text-xs font-semibold text-muted-foreground">
        <span>Last {trend.length} graded moves</span>
        <span>10-move average: {Math.round(latest)}%</span>
      </p>
    </div>
  );
}

export function StatsPanel({
  moves,
  games,
  tier,
  onReset,
}: {
  moves: SavedMove[];
  games: SavedGame[];
  tier: Tier;
  onReset: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const summary = summarize(moves);
  // Tier progress only counts the moves played at the tier that is selected.
  const atTier = summarize(moves.filter((move) => move.tier === tier.id));
  const progress = tierProgress(tier, atTier.moves, atTier.accuracy);
  const accuracy = Math.round(summary.accuracy);
  const tierAccuracy = Math.round(atTier.accuracy);
  const qualityRows = [
    { label: "Best", quality: "brilliant" as const, count: summary.counts.brilliant },
    { label: "Great", quality: "best" as const, count: summary.counts.best },
    { label: "Good", quality: "good" as const, count: summary.counts.good },
    { label: "Inaccuracy", quality: "inaccuracy" as const, count: summary.counts.inaccuracy },
    { label: "Mistake", quality: "mistake" as const, count: summary.counts.mistake },
    { label: "Blunder", quality: "blunder" as const, count: summary.counts.blunder },
  ];
  const most = Math.max(1, ...qualityRows.map((row) => row.count));
  const wins = games.filter((game) => game.outcome === "win").length;
  const losses = games.filter((game) => game.outcome === "loss").length;
  const draws = games.filter((game) => game.outcome === "draw").length;
  const cpLoss = averageCpLoss(moves);
  const bestFinds = moves
    .filter((move) => move.quality === "brilliant" || move.quality === "best")
    .slice(-3)
    .reverse();
  const biggestSlips = moves
    .filter(
      (move) =>
        move.cpLoss !== undefined &&
        (move.quality === "inaccuracy" || move.quality === "mistake" || move.quality === "blunder"),
    )
    .sort((a, b) => (b.cpLoss ?? 0) - (a.cpLoss ?? 0))
    .slice(0, 3);

  return (
    <div className="grid animate-rise gap-5 lg:grid-cols-3">
      <section className="card-surface p-6">
        <h2 className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
          Game record
        </h2>
        <div className="mt-5 grid grid-cols-3 gap-2 text-center">
          {[
            { label: "Wins", value: wins, color: "text-emerald" },
            { label: "Losses", value: losses, color: "text-destructive" },
            { label: "Draws", value: draws, color: "text-sky" },
          ].map((item) => (
            <div key={item.label} className="rounded-xl bg-muted p-3">
              <p className={`text-2xl font-extrabold tabular-nums ${item.color}`}>{item.value}</p>
              <p className="mt-1 text-xs font-semibold text-muted-foreground">{item.label}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">{games.length} completed games</p>
      </section>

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
          {qualityRows.map(({ label, quality, count }) => {
            return (
              <li
                key={label}
                className="grid grid-cols-[6.5rem_minmax(0,1fr)_2rem] items-center gap-3"
              >
                <span className="text-sm font-semibold">{label}</span>
                <span className="h-2.5 overflow-hidden rounded-full bg-muted">
                  <span
                    className={`block h-full rounded-full transition-[width] duration-700 ease-out ${QUALITY_STYLE[quality].bar}`}
                    style={{ width: `${(count / most) * 100}%` }}
                  />
                </span>
                <span
                  data-testid={`count-${label.toLowerCase()}`}
                  className="text-right font-mono text-sm font-bold tabular-nums"
                >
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
            data-testid="tier-progress"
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
              ? `You're holding ${tierAccuracy}% — try the ${progress.next.name} tier for a tougher coach.`
              : `You're holding ${tierAccuracy}% at the top tier. Keep it up!`
            : `Hold ${tier.targetAccuracy}% accuracy over ${MOVES_TO_MASTER} graded moves at this tier${
                progress.movesLeft ? ` — ${progress.movesLeft} to go` : ""
              }.`}
        </p>
      </section>

      <section className="card-surface p-6">
        <h2 className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
          Move quality details
        </h2>
        <dl className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-muted p-3">
            <dt className="text-xs font-semibold text-muted-foreground">Average centipawn loss</dt>
            <dd data-testid="average-cp-loss" className="mt-1 text-2xl font-extrabold tabular-nums">
              {cpLoss === null ? "—" : cpLoss.toFixed(0)}
            </dd>
          </div>
          <div className="rounded-xl bg-muted p-3">
            <dt className="text-xs font-semibold text-muted-foreground">Longest clean streak</dt>
            <dd
              data-testid="longest-clean-streak"
              className="mt-1 text-2xl font-extrabold tabular-nums"
            >
              {longestCleanStreak(moves)}
            </dd>
          </div>
        </dl>
        <p className="mt-3 text-xs text-muted-foreground">
          Average loss shown in centipawns; clean moves are Best, Great, or Good.
        </p>
      </section>

      <section className="card-surface p-6">
        <h2 className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
          Best finds
        </h2>
        {bestFinds.length ? (
          <ul className="mt-4 space-y-2">
            {bestFinds.map((move, index) => (
              <li
                key={`${move.san}-${index}`}
                className="flex items-center justify-between gap-3 rounded-xl bg-emerald-soft px-3 py-2"
              >
                <span className="truncate font-mono text-sm font-semibold">
                  {move.san ?? QUALITY_LABEL[move.quality]}
                </span>
                <span className="shrink-0 text-xs font-bold text-emerald">
                  {QUALITY_LABEL[move.quality]}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            Your standout moves will show up here.
          </p>
        )}
      </section>

      <section className="card-surface p-6">
        <h2 className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
          Biggest slips
        </h2>
        {biggestSlips.length ? (
          <ul className="mt-4 space-y-2">
            {biggestSlips.map((move, index) => (
              <li key={`${move.san}-${index}`} className="rounded-xl bg-amber-soft px-3 py-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="truncate font-mono text-sm font-semibold">
                    {move.san ?? QUALITY_LABEL[move.quality]}
                  </span>
                  <span className="shrink-0 font-mono text-xs font-bold">{move.cpLoss} cp</span>
                </div>
                {move.better ? (
                  <p className="mt-1 text-xs text-muted-foreground">Stronger was {move.better}</p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            No recorded slips yet. Keep playing to see opportunities.
          </p>
        )}
      </section>

      <section className="card-surface p-6 lg:col-span-3">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <div className="min-w-0">
            <h2 className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
              Accuracy history
            </h2>
            <p className="mt-1 truncate text-xs text-muted-foreground">
              Saved in this browser, so it's still here after a refresh.
            </p>
          </div>
          {confirming ? (
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => {
                  onReset();
                  setConfirming(false);
                }}
                className="rounded-full bg-destructive px-3 py-1.5 text-xs font-bold text-primary-foreground focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden"
              >
                Yes, clear
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden"
              >
                Keep
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              disabled={summary.moves === 0 && games.length === 0}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold transition-colors hover:border-primary hover:bg-indigo-soft focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden disabled:opacity-50"
            >
              <RotateCcw className="size-3.5" />
              Reset Stats
            </button>
          )}
        </div>
        <AccuracyTrend moves={moves} />
      </section>
    </div>
  );
}

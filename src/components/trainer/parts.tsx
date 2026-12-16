import { useState, type ReactNode } from "react";

import type { Ply } from "@/hooks/use-trainer-game";

import { Flag, X } from "lucide-react";

import { QUALITY_STYLE } from "./quality-style";

export function PillButton({
  onClick,
  disabled,
  pressed,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled === true}
      aria-pressed={pressed}
      className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold shadow-card transition-all hover:-translate-y-0.5 hover:border-sky focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden disabled:translate-y-0 disabled:opacity-50 aria-pressed:border-primary aria-pressed:bg-indigo-soft"
    >
      {children}
    </button>
  );
}

export function ResignButton({ onResign }: { onResign: () => void }) {
  const [confirming, setConfirming] = useState(false);

  if (confirming) {
    return (
      <div className="inline-flex items-center gap-2 rounded-full border border-destructive/30 bg-card px-3 py-1.5">
        <span className="text-sm font-semibold">Resign this game?</span>
        <button
          type="button"
          onClick={() => {
            onResign();
            setConfirming(false);
          }}
          className="rounded-full bg-destructive px-3 py-1 text-xs font-bold text-destructive-foreground focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden"
        >
          Confirm
        </button>
        <button
          type="button"
          aria-label="Cancel resignation"
          onClick={() => setConfirming(false)}
          className="grid size-6 place-items-center rounded-full text-muted-foreground hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden"
        >
          <X className="size-3.5" />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setConfirming(true)}
      className="inline-flex items-center gap-2 rounded-full border border-destructive/35 bg-card px-4 py-2 text-sm font-semibold text-destructive transition-colors hover:bg-destructive/10 focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden"
    >
      <Flag className="size-4" />
      Resign
    </button>
  );
}

export function MoveList({
  plies,
  numbered,
  showQuality = true,
}: {
  plies: Ply[];
  numbered: boolean;
  /** Grades are feedback, so the test mode hides them until the review. */
  showQuality?: boolean;
}) {
  return (
    <section className="card-surface p-5">
      <h2 className="text-xs font-bold tracking-widest text-muted-foreground uppercase">Moves</h2>
      {plies.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No moves yet.</p>
      ) : (
        <ol
          data-testid="move-list"
          className="mt-3 flex max-h-40 flex-wrap gap-x-1.5 gap-y-1.5 overflow-y-auto"
        >
          {plies.map((ply, index) => (
            <li
              key={index}
              className="inline-flex items-center gap-1.5 rounded-lg bg-muted px-2 py-1 font-mono text-[13px] font-medium"
            >
              {numbered && index % 2 === 0 ? (
                <span className="text-muted-foreground">{index / 2 + 1}.</span>
              ) : null}
              {ply.san}
              {showQuality && ply.quality ? (
                <span className={`size-2 rounded-full ${QUALITY_STYLE[ply.quality].dot}`} />
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

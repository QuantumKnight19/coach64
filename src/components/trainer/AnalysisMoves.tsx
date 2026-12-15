import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import type { ReactNode } from "react";

import type { Ply } from "@/hooks/use-trainer-game";

import { QUALITY_STYLE } from "./quality-style";

function StepButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="grid size-8 place-items-center rounded-full border border-border bg-card text-primary transition-colors hover:border-sky hover:bg-sky-soft focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden disabled:opacity-40 disabled:hover:border-border disabled:hover:bg-card"
    >
      {children}
    </button>
  );
}

/** The analysis board's move list: step through the line or click any move to jump to it. */
export function AnalysisMoves({
  plies,
  upcoming,
  busy,
  onGoTo,
}: {
  plies: Ply[];
  /** Moves that were stepped back over and can be replayed. */
  upcoming: Ply[];
  busy: boolean;
  onGoTo: (count: number) => void;
}) {
  const all = [...plies, ...upcoming];
  const at = plies.length;
  const offset = all[0]?.color === "b" ? 1 : 0;
  return (
    <section className="card-surface p-5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h2 className="truncate text-xs font-bold tracking-widest text-muted-foreground uppercase">Moves</h2>
        <div className="flex shrink-0 gap-1.5">
          <StepButton label="Go to start" onClick={() => onGoTo(0)} disabled={busy || at === 0}>
            <ChevronsLeft className="size-4" />
          </StepButton>
          <StepButton label="Previous move" onClick={() => onGoTo(at - 1)} disabled={busy || at === 0}>
            <ChevronLeft className="size-4" />
          </StepButton>
          <StepButton label="Next move" onClick={() => onGoTo(at + 1)} disabled={busy || at === all.length}>
            <ChevronRight className="size-4" />
          </StepButton>
          <StepButton label="Go to end" onClick={() => onGoTo(all.length)} disabled={busy || at === all.length}>
            <ChevronsRight className="size-4" />
          </StepButton>
        </div>
      </div>
      {all.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Move the pieces for both sides, or click an engine line to try it.
        </p>
      ) : (
        <>
          <ol data-testid="analysis-moves" className="mt-3 flex max-h-44 flex-wrap gap-1.5 overflow-y-auto">
            {all.map((ply, index) => {
              const slot = index + offset;
              const current = index === at - 1;
              return (
                <li key={index} className="inline-flex items-center gap-1">
                  {slot % 2 === 0 || index === 0 ? (
                    <span className="font-mono text-[13px] text-muted-foreground">
                      {Math.floor(slot / 2) + 1}
                      {slot % 2 === 0 ? "." : "…"}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    aria-current={current ? "step" : undefined}
                    disabled={busy}
                    onClick={() => onGoTo(index + 1)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-mono text-[13px] font-medium transition-colors hover:bg-sky-soft focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden aria-[current=step]:bg-primary aria-[current=step]:text-primary-foreground ${
                      index >= at ? "bg-transparent text-muted-foreground" : "bg-muted"
                    }`}
                  >
                    {ply.san}
                    {ply.quality ? <span className={`size-2 rounded-full ${QUALITY_STYLE[ply.quality].dot}`} /> : null}
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="mt-3 text-xs text-muted-foreground">Tip: the ← and → keys step through the moves.</p>
        </>
      )}
    </section>
  );
}

import type { Move } from "chess.js";
import { Check } from "lucide-react";
import { useState } from "react";

import type { CcaKind, CcaScan } from "@/lib/chess/tactics";

const ROWS = [
  { key: "checks", label: "Checks", hint: "Can I check the king?", dot: "bg-cca-check" },
  { key: "captures", label: "Captures", hint: "What can I take?", dot: "bg-cca-capture" },
  { key: "attacks", label: "Attacks", hint: "What can I threaten?", dot: "bg-cca-attack" },
] as const;

function names(moves: readonly Move[]) {
  const shown = moves.slice(0, 4).map((move) => move.san);
  return moves.length > 4 ? `${shown.join(", ")} +${moves.length - 4} more` : shown.join(", ");
}

function Checklist({
  scan,
  selected,
  ranked,
  onSelect,
  active,
}: {
  scan: CcaScan;
  selected: CcaKind | null;
  ranked: readonly Move[];
  onSelect: (kind: CcaKind | null) => void;
  active: boolean;
}) {
  // A row stays ticked once it has been looked at in this position.
  const [seen, setSeen] = useState<Record<string, boolean>>({});
  return (
    <div className="mt-4 animate-rise">
      <p className="text-sm text-muted-foreground">
        {active
          ? "Tap a row to see every move of that kind on the board. Arrows mark the strongest."
          : "Your checklist returns on your turn."}
      </p>
      <ul className="mt-3 space-y-2">
        {ROWS.map((row) => {
          const on = selected === row.key;
          const done = seen[row.key] === true || on;
          const moves = on ? ranked : scan[row.key];
          return (
            <li key={row.key}>
              <button
                type="button"
                aria-pressed={on}
                aria-label={row.label}
                disabled={!active}
                onClick={() => {
                  setSeen((state) => ({ ...state, [row.key]: true }));
                  onSelect(on ? null : row.key);
                }}
                className={`grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden disabled:opacity-60 ${
                  on
                    ? "border-primary bg-indigo-soft"
                    : done
                      ? "border-emerald bg-emerald-soft"
                      : "border-border bg-card hover:border-sky"
                }`}
              >
                <span
                  className={`grid size-5 place-items-center rounded-md border transition-colors ${
                    done ? "border-emerald bg-emerald text-primary-foreground" : "border-input"
                  }`}
                >
                  {done ? <Check className="size-3.5" strokeWidth={3} /> : null}
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <span className={`size-2 shrink-0 rounded-full ${row.dot}`} />
                    {row.label}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {done ? (moves.length ? names(moves) : "None in this position") : row.hint}
                  </span>
                </span>
                {done ? (
                  <span className="font-mono text-sm font-bold tabular-nums">{moves.length}</span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function CcaWidget({
  fen,
  scan,
  enabled,
  onToggle,
  selected,
  ranked,
  onSelect,
  active,
}: {
  fen: string;
  scan: CcaScan;
  enabled: boolean;
  onToggle: () => void;
  /** The kind of move highlighted on the board right now. */
  selected: CcaKind | null;
  /** The selected kind's moves, strongest first. */
  ranked: readonly Move[];
  onSelect: (kind: CcaKind | null) => void;
  active: boolean;
}) {
  return (
    <section className="card-surface p-5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="min-w-0">
          <h2 className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
            CCA checklist
          </h2>
          <p className="truncate text-sm font-semibold">Checks · Captures · Attacks</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="CCA checklist"
          onClick={onToggle}
          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden ${
            enabled ? "bg-primary" : "bg-input"
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-card shadow-card transition-transform duration-200 ${
              enabled ? "translate-x-5" : ""
            }`}
          />
        </button>
      </div>
      {enabled ? (
        <Checklist
          key={fen}
          scan={scan}
          selected={selected}
          ranked={ranked}
          onSelect={onSelect}
          active={active}
        />
      ) : null}
    </section>
  );
}

import { validateFen, type Color } from "chess.js";
import { ArrowLeftRight, FlaskConical, Plus, Undo2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";

import { useTrainerGame, type Ply, type TrainerGame } from "@/hooks/use-trainer-game";
import { explainPosition, type MoveReview } from "@/lib/chess/coach";
import { DEFAULT_LAB_FEN, PRESET_GROUPS } from "@/lib/chess/presets";
import { formatEval } from "@/lib/chess/quality";
import { MAX_SAVED_MOVES, loadStats, saveStats, type SavedMove } from "@/lib/chess/stats-store";
import { sanLine, scanCca, type CcaScan } from "@/lib/chess/tactics";
import { getTier, type Tier, type TierId } from "@/lib/chess/tiers";

import { Board, type BoardArrow, type BoardMark } from "./Board";
import { CcaWidget } from "./CcaWidget";
import { CoachCard } from "./CoachCard";
import { QUALITY_STYLE, cssVar } from "./quality-style";
import { StatsPanel } from "./StatsPanel";
import { TierPicker } from "./TierPicker";

export type TrainerMode = "play" | "lab" | "stats";

const MAX_ARROWS = 14;

function ccaArrows(scan: CcaScan): BoardArrow[] {
  const groups = [
    { moves: scan.checks, color: cssVar("--cca-check") },
    { moves: scan.captures, color: cssVar("--cca-capture") },
    { moves: scan.attacks, color: cssVar("--cca-attack") },
  ];
  const seen = new Set<string>();
  const arrows: BoardArrow[] = [];
  for (const group of groups) {
    for (const move of group.moves) {
      const key = move.from + move.to;
      if (seen.has(key) || arrows.length >= MAX_ARROWS) continue;
      seen.add(key);
      arrows.push({ startSquare: move.from, endSquare: move.to, color: group.color });
    }
  }
  return arrows;
}

/** Board extras shared by both training modes: the CCA scan and the better-move arrow. */
function useBoardAids(game: TrainerGame) {
  const [ccaFen, setCcaFen] = useState<string | null>(null);
  const [hint, setHint] = useState<BoardArrow | null>(null);
  const [hintFen, setHintFen] = useState<string | null>(null);
  const scan = useMemo(() => scanCca(game.fen), [game.fen]);
  const ccaShown = ccaFen === game.fen;
  const hintShown = hint !== null && hintFen === game.fen;

  const arrows = useMemo(() => {
    const list = ccaShown ? ccaArrows(scan) : [];
    if (hintShown && hint) {
      return [
        ...list.filter((a) => a.startSquare !== hint.startSquare || a.endSquare !== hint.endSquare),
        hint,
      ];
    }
    return list;
  }, [ccaShown, hintShown, hint, scan]);

  /** Takes the move back and points at the stronger one on the restored board. */
  const retryWithHint = () => {
    const review = game.review;
    if (!review?.betterMove) return;
    setHint({
      startSquare: review.betterMove.from,
      endSquare: review.betterMove.to,
      color: cssVar("--arrow-best"),
    });
    setHintFen(review.fenBefore);
    game.undo();
  };

  /** Rings on the squares the arrows point at (and the hinted piece). */
  const marks = useMemo(() => {
    const list: BoardMark[] = arrows.map((a) => ({ square: a.endSquare, color: a.color }));
    if (hintShown && hint) list.push({ square: hint.startSquare, color: hint.color });
    return list;
  }, [arrows, hintShown, hint]);

  return {
    scan,
    arrows,
    marks,
    ccaShown,
    toggleCca: () => setCcaFen(ccaShown ? null : game.fen),
    retryWithHint,
  };
}

function PillButton({
  onClick,
  disabled,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled === true}
      className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold shadow-card transition-all hover:-translate-y-0.5 hover:border-sky focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden disabled:translate-y-0 disabled:opacity-50"
    >
      {children}
    </button>
  );
}

function MoveList({ plies, numbered }: { plies: Ply[]; numbered: boolean }) {
  return (
    <section className="card-surface p-5">
      <h2 className="text-xs font-bold tracking-widest text-muted-foreground uppercase">Moves</h2>
      {plies.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No moves yet.</p>
      ) : (
        <ol data-testid="move-list" className="mt-3 flex max-h-40 flex-wrap gap-x-1.5 gap-y-1.5 overflow-y-auto">
          {plies.map((ply, index) => (
            <li
              key={index}
              className="inline-flex items-center gap-1.5 rounded-lg bg-muted px-2 py-1 font-mono text-[13px] font-medium"
            >
              {numbered && index % 2 === 0 ? (
                <span className="text-muted-foreground">{index / 2 + 1}.</span>
              ) : null}
              {ply.san}
              {ply.quality ? (
                <span className={`size-2 rounded-full ${QUALITY_STYLE[ply.quality].dot}`} />
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function PlayView({ game, tier }: { game: TrainerGame; tier: Tier }) {
  const aids = useBoardAids(game);
  const [ccaOn, setCcaOn] = useState(true);
  const side: Color = game.playerColor;
  const yourTurn = game.movable !== null;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="min-w-0 space-y-4">
        <Board
          game={game}
          orientation={side === "w" ? "white" : "black"}
          arrows={aids.arrows}
          marks={aids.marks}
        />
        <div className="flex flex-wrap gap-2 pl-12">
          <PillButton onClick={() => game.reset()}>
            <Plus className="size-4 text-primary" />
            New game
          </PillButton>
          <PillButton onClick={game.undo} disabled={!game.canUndo}>
            <Undo2 className="size-4 text-primary" />
            Undo
          </PillButton>
          <PillButton onClick={() => game.reset({ playerColor: side === "w" ? "b" : "w" })}>
            <ArrowLeftRight className="size-4 text-primary" />
            Play as {side === "w" ? "Black" : "White"}
          </PillButton>
        </div>
      </div>
      <div className="min-w-0 space-y-4">
        <CoachCard
          game={game}
          tier={tier}
          versusCoach
          onRetryWithHint={aids.retryWithHint}
        />
        <CcaWidget
          fen={game.fen}
          scan={aids.scan}
          enabled={ccaOn}
          onToggle={() => setCcaOn((on) => !on)}
          revealed={aids.ccaShown}
          onReveal={aids.toggleCca}
          active={yourTurn}
        />
        <MoveList plies={game.plies} numbered />
      </div>
    </div>
  );
}

function LabView({ game, tier }: { game: TrainerGame; tier: Tier }) {
  const aids = useBoardAids(game);
  const [ccaOn, setCcaOn] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [orientation, setOrientation] = useState<"white" | "black">("white");
  const analysis = game.analysis;
  const brief = useMemo(
    () => (analysis && analysis.fen === game.fen ? explainPosition(tier.id, analysis) : null),
    [analysis, game.fen, tier.id],
  );

  const load = (fen: string) => {
    const cleaned = fen.trim().replace(/\s+/g, " ");
    const check = validateFen(cleaned);
    if (!check.ok) {
      setError(check.error ?? "That FEN is not a valid position.");
      return;
    }
    setError(null);
    setDraft("");
    game.reset({ fen: cleaned });
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    load(draft);
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="min-w-0 space-y-4">
        <Board game={game} orientation={orientation} arrows={aids.arrows} marks={aids.marks} />
        <div className="flex flex-wrap gap-2 pl-12">
          <PillButton onClick={game.undo} disabled={!game.canUndo}>
            <Undo2 className="size-4 text-primary" />
            Take back
          </PillButton>
          <PillButton onClick={() => setOrientation((o) => (o === "white" ? "black" : "white"))}>
            <ArrowLeftRight className="size-4 text-primary" />
            Flip board
          </PillButton>
        </div>
        <p data-testid="current-fen" className="truncate pl-12 font-mono text-xs text-muted-foreground">
          {game.fen}
        </p>
      </div>

      <div className="min-w-0 space-y-4">
        <section className="card-surface p-5">
          <h2 className="flex items-center gap-2 text-xs font-bold tracking-widest text-muted-foreground uppercase">
            <FlaskConical className="size-4 text-primary" />
            FEN lab
          </h2>
          <form onSubmit={onSubmit} className="mt-3 flex gap-2">
            <label htmlFor="fen-input" className="sr-only">
              FEN string
            </label>
            <input
              id="fen-input"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Paste a FEN string"
              spellCheck={false}
              className="min-w-0 flex-1 rounded-full border border-input bg-card px-4 py-2 font-mono text-xs focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden"
            />
            <button
              type="submit"
              disabled={draft.trim() === ""}
              className="bg-brand shrink-0 rounded-full px-4 py-2 text-sm font-bold text-primary-foreground shadow-glow transition-transform hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden disabled:translate-y-0 disabled:opacity-50"
            >
              Load
            </button>
          </form>
          {error ? (
            <p role="alert" className="mt-2 text-sm font-medium text-destructive">
              {error}
            </p>
          ) : null}
          {PRESET_GROUPS.map((group) => (
            <div key={group.label} role="group" aria-label={group.label} className="mt-4">
              <p className="text-[11px] font-bold tracking-widest text-muted-foreground uppercase">
                {group.label}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {group.presets.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    aria-pressed={game.plies.length === 0 && game.fen === preset.fen}
                    onClick={() => load(preset.fen)}
                    className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </section>

        <section className="card-surface p-5" aria-live="polite">
          <h2 className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
            Position read
          </h2>
          {brief && analysis ? (
            <div key={analysis.fen} className="animate-rise">
              <p data-testid="verdict" className="mt-3 text-lg font-extrabold">
                {brief.verdict}
              </p>
              <p className="mt-1 text-[15px] leading-relaxed">{brief.summary}</p>
              {brief.hint ? (
                <p className="mt-3 rounded-xl bg-emerald-soft p-3 text-sm leading-relaxed">{brief.hint}</p>
              ) : null}
              {analysis.lines.length ? (
                <ol data-testid="engine-lines" className="mt-4 space-y-1.5">
                  {analysis.lines.map((line, index) => (
                    <li key={index} className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-baseline gap-2">
                      <span className="rounded-md bg-indigo-soft px-1.5 py-0.5 text-center font-mono text-xs font-bold text-accent-foreground">
                        {formatEval(line.cp, line.mate)}
                      </span>
                      <span className="truncate font-mono text-[13px]">
                        {sanLine(analysis.fen, line.moves, 8).join(" ")}
                      </span>
                    </li>
                  ))}
                </ol>
              ) : null}
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">Reading the position…</p>
          )}
        </section>

        <CoachCard
          game={game}
          tier={tier}
          versusCoach={false}
          onRetryWithHint={aids.retryWithHint}
        />
        <CcaWidget
          fen={game.fen}
          scan={aids.scan}
          enabled={ccaOn}
          onToggle={() => setCcaOn((on) => !on)}
          revealed={aids.ccaShown}
          onReveal={aids.toggleCca}
          active={game.movable !== null}
        />
      </div>
    </div>
  );
}

export default function Trainer({ mode }: { mode: TrainerMode }) {
  // Browser-only component, so reading saved stats while rendering is safe.
  const [saved] = useState(loadStats);
  const [tierId, setTierId] = useState<TierId>(saved.tier);
  const [graded, setGraded] = useState<SavedMove[]>(saved.moves);
  const tier = getTier(tierId);

  useEffect(() => {
    saveStats({ tier: tierId, moves: graded });
  }, [tierId, graded]);

  const record = useCallback(
    (review: MoveReview) => {
      setGraded((list) =>
        [...list, { quality: review.quality, accuracy: review.accuracy, tier: tierId }].slice(
          -MAX_SAVED_MOVES,
        ),
      );
    },
    [tierId],
  );

  const play = useTrainerGame({ versusCoach: true, tier, onReview: record });
  const lab = useTrainerGame({ versusCoach: false, tier, initialFen: DEFAULT_LAB_FEN });

  return (
    <div className="space-y-5">
      <TierPicker value={tierId} onChange={setTierId} />
      {mode === "play" ? <PlayView game={play} tier={tier} /> : null}
      {mode === "lab" ? <LabView game={lab} tier={tier} /> : null}
      {mode === "stats" ? <StatsPanel moves={graded} tier={tier} onReset={() => setGraded([])} /> : null}
    </div>
  );
}

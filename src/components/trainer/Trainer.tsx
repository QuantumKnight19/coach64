import { validateFen, type Color } from "chess.js";
import { ArrowLeftRight, FlaskConical, Plus, Undo2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

import { useTrainerGame, type TrainerGame } from "@/hooks/use-trainer-game";
import { buildHint, explainPosition, type MoveReview } from "@/lib/chess/coach";
import { DEFAULT_ANALYSIS_FEN, PRESET_GROUPS } from "@/lib/chess/presets";
import { formatEval } from "@/lib/chess/quality";
import { MAX_SAVED_MOVES, loadStats, saveStats, type SavedMove } from "@/lib/chess/stats-store";
import { rankForcing, sanLine, scanCca, type CcaKind } from "@/lib/chess/tactics";
import { getTier, type Tier, type TierId } from "@/lib/chess/tiers";

import { Board, type BoardArrow, type BoardMark } from "./Board";
import { CcaWidget } from "./CcaWidget";
import { CoachCard } from "./CoachCard";
import { CoachWarning } from "./CoachWarning";
import { HintCard } from "./HintCard";
import { MoveList, PillButton } from "./parts";
import { cssVar } from "./quality-style";
import { StatsPanel } from "./StatsPanel";
import { TestView } from "./TestView";
import { TierPicker } from "./TierPicker";

export type TrainerMode = "play" | "test" | "lab" | "stats";

/** How many of a kind's strongest moves get an arrow; every move gets a ring. */
const STRONGEST_ARROWS = 3;

const CCA_COLOR: Record<CcaKind, string> = {
  checks: "--cca-check",
  captures: "--cca-capture",
  attacks: "--cca-attack",
};

/** The coach's board aids: the clickable CCA scan and the step-by-step hint. */
function useBoardAids(game: TrainerGame, tier: Tier) {
  const [pick, setPick] = useState<{ fen: string; kind: CcaKind } | null>(null);
  const [revealed, setRevealed] = useState<{ fen: string; level: 1 | 2 } | null>(null);
  const [walk, setWalk] = useState<{ fenAfter: string; text: string } | null>(null);

  // Every aid belongs to one position and disappears when the board changes.
  const kind = pick && pick.fen === game.fen ? pick.kind : null;
  const level: 0 | 1 | 2 = revealed && revealed.fen === game.fen ? revealed.level : 0;
  const analysis = game.analysis && game.analysis.fen === game.fen ? game.analysis : null;

  const scan = useMemo(() => scanCca(game.fen), [game.fen]);
  const hint = useMemo(() => (analysis ? buildHint(tier.id, analysis) : null), [analysis, tier.id]);
  const ranked = useMemo(() => {
    if (!kind) return [];
    const engine = (analysis?.lines ?? []).flatMap((line) => line.moves.slice(0, 1));
    return rankForcing(scan[kind], engine);
  }, [kind, scan, analysis]);

  const { arrows, marks } = useMemo(() => {
    const arrowList: BoardArrow[] = [];
    const markList: BoardMark[] = [];
    if (kind) {
      const color = cssVar(CCA_COLOR[kind]);
      for (const move of ranked) markList.push({ square: move.to, color });
      const drawn = new Set<string>();
      for (const move of ranked) {
        if (arrowList.length >= STRONGEST_ARROWS) break;
        const key = move.from + move.to;
        if (drawn.has(key)) continue;
        drawn.add(key);
        arrowList.push({ startSquare: move.from, endSquare: move.to, color });
      }
    }
    if (hint && level >= 1) {
      const color = cssVar("--arrow-best");
      markList.push({ square: hint.move.from, color });
      if (level === 2) {
        const same = (a: BoardArrow) => a.startSquare === hint.move.from && a.endSquare === hint.move.to;
        const others = arrowList.filter((a) => !same(a));
        arrowList.length = 0;
        arrowList.push(...others, { startSquare: hint.move.from, endSquare: hint.move.to, color });
        markList.push({ square: hint.move.to, color });
      }
    }
    return { arrows: arrowList, marks: markList };
  }, [kind, ranked, hint, level]);

  /** Nudge, then the exact square, then the coach plays the move. */
  const nextHint = () => {
    if (!hint || game.movable === null) return;
    if (level < 2) {
      setRevealed({ fen: game.fen, level: level === 0 ? 1 : 2 });
      return;
    }
    const played = game.tryMove(hint.move.from, hint.move.to, hint.move.promotion ?? undefined, true);
    if (played) setWalk({ fenAfter: hint.fenAfter, text: hint.walkthrough });
  };

  /** Takes the move back and points at the stronger one on the restored board. */
  const retryWithHint = () => {
    const review = game.review;
    if (!review?.betterMove) return;
    setRevealed({ fen: review.fenBefore, level: 2 });
    game.undo();
  };

  // The walkthrough stays up until the player's next move of their own.
  const recent = game.plies.slice(-2);
  const walkthrough = walk && recent.some((ply) => ply.fenAfter === walk.fenAfter) ? walk.text : null;

  return {
    scan,
    ranked,
    arrows,
    marks,
    kind,
    selectKind: (next: CcaKind | null) => setPick(next ? { fen: game.fen, kind: next } : null),
    hint,
    level,
    glow: level === 2 && hint !== null,
    walkthrough,
    nextHint,
    retryWithHint,
  };
}

function PlayView({ game, tier }: { game: TrainerGame; tier: Tier }) {
  const aids = useBoardAids(game, tier);
  const [ccaOn, setCcaOn] = useState(true);
  const [threatFen, setThreatFen] = useState<string | null>(null);
  const side: Color = game.playerColor;
  const yourTurn = game.movable !== null;
  const warning = game.warning;
  const threat = warning?.threat ?? null;
  const threatShown = threat !== null && threatFen === game.fen;

  // The threat is drawn on the board as it stands after the risky move.
  const { arrows, marks } = useMemo(() => {
    if (!threat || !threatShown) return { arrows: aids.arrows, marks: aids.marks };
    const color = cssVar("--arrow-threat");
    return {
      arrows: [...aids.arrows, { startSquare: threat.from, endSquare: threat.to, color }],
      marks: [...aids.marks, { square: threat.to, color }],
    };
  }, [aids.arrows, aids.marks, threat, threatShown]);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="min-w-0 space-y-4">
        <Board
          game={game}
          orientation={side === "w" ? "white" : "black"}
          arrows={arrows}
          marks={marks}
          glow={aids.glow}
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
        {warning ? (
          <CoachWarning
            warning={warning}
            threatShown={threatShown}
            onToggleThreat={() => setThreatFen(threatShown ? null : game.fen)}
            onRethink={game.rethink}
            onPlayAnyway={game.playAnyway}
          />
        ) : null}
        <CoachCard game={game} tier={tier} versusCoach onRetryWithHint={aids.retryWithHint} />
        <HintCard
          hint={aids.hint}
          level={aids.level}
          walkthrough={aids.walkthrough}
          active={yourTurn}
          onNext={aids.nextHint}
        />
        <CcaWidget
          fen={game.fen}
          scan={aids.scan}
          enabled={ccaOn}
          onToggle={() => setCcaOn((on) => !on)}
          selected={aids.kind}
          ranked={aids.ranked}
          onSelect={aids.selectKind}
          active={yourTurn}
        />
        <MoveList plies={game.plies} numbered />
      </div>
    </div>
  );
}

function LabView({ game, tier }: { game: TrainerGame; tier: Tier }) {
  const aids = useBoardAids(game, tier);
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
        <Board
          game={game}
          orientation={orientation}
          arrows={aids.arrows}
          marks={aids.marks}
          glow={aids.glow}
        />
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
        <p className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-3 pl-12 text-xs">
          <span data-testid="side-to-move" className="font-bold text-foreground">
            {game.result ?? (game.turn === "w" ? "White to move" : "Black to move")}
          </span>
          <span data-testid="current-fen" className="truncate font-mono text-muted-foreground">
            {game.fen}
          </span>
        </p>
        <div className="pl-12">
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
        </div>
      </div>

      <div className="min-w-0 space-y-4">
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
          selected={aids.kind}
          ranked={aids.ranked}
          onSelect={aids.selectKind}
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
    saveStats({ tier: tierId, moves: graded, games: saved.games });
  }, [tierId, graded, saved.games]);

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

  const play = useTrainerGame({ versusCoach: true, tier, warn: true, onReview: record });
  const test = useTrainerGame({ versusCoach: true, tier, onReview: record });
  const lab = useTrainerGame({ versusCoach: false, tier, initialFen: DEFAULT_ANALYSIS_FEN });

  return (
    <div className="space-y-5">
      <TierPicker value={tierId} onChange={setTierId} />
      {mode === "play" ? <PlayView game={play} tier={tier} /> : null}
      {mode === "test" ? <TestView game={test} tier={tier} /> : null}
      {mode === "lab" ? <LabView game={lab} tier={tier} /> : null}
      {mode === "stats" ? <StatsPanel moves={graded} tier={tier} onReset={() => setGraded([])} /> : null}
    </div>
  );
}

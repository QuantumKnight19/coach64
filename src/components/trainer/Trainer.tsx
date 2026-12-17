import { validateFen, type Color } from "chess.js";
import {
  ArrowLeftRight,
  ChessKnight,
  Copy,
  Palette,
  Plus,
  Swords,
  Undo2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { useTrainerGame, type TrainerGame } from "@/hooks/use-trainer-game";
import { buildHint, explainPosition, type MoveReview } from "@/lib/chess/coach";
import { DEFAULT_ANALYSIS_FEN, PRESET_GROUPS } from "@/lib/chess/presets";
import { formatEval } from "@/lib/chess/quality";
import {
  MAX_SAVED_GAMES,
  MAX_SAVED_MOVES,
  loadStats,
  saveStats,
  type GameMode,
  type SavedGame,
  type SavedMove,
} from "@/lib/chess/stats-store";
import { rankForcing, sanLine, scanCca, type CcaKind } from "@/lib/chess/tactics";
import { getTier, type Tier, type TierId } from "@/lib/chess/tiers";
import {
  BOARD_THEMES,
  loadBoardTheme,
  parseBoardTheme,
  saveBoardTheme,
  type BoardThemeId,
} from "@/lib/chess/board-themes";

import { Board, type BoardArrow, type BoardMark } from "./Board";
import { AnalysisMoves } from "./AnalysisMoves";
import { CcaWidget } from "./CcaWidget";
import { CoachCard } from "./CoachCard";
import { CoachWarning } from "./CoachWarning";
import { HintCard } from "./HintCard";
import { MoveList, PillButton, ResignButton } from "./parts";
import { cssVar } from "./quality-style";
import { StatsPanel } from "./StatsPanel";
import { TestView } from "./TestView";
import { TierPicker } from "./TierPicker";

export type TrainerMode = "play" | "test" | "analysis" | "stats";

function BoardThemePicker() {
  const [theme, setTheme] = useState<BoardThemeId>(loadBoardTheme);

  useEffect(() => {
    document.documentElement.dataset["boardTheme"] = theme;
    saveBoardTheme(theme);
  }, [theme]);

  return (
    <label className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-sm font-semibold shadow-card">
      <Palette className="size-4 text-primary" />
      <span className="text-muted-foreground">Board theme</span>
      <select
        aria-label="Board color theme"
        value={theme}
        onChange={(event) => setTheme(parseBoardTheme(event.target.value))}
        className="max-w-40 bg-transparent text-foreground outline-hidden"
      >
        {BOARD_THEMES.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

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
        const same = (a: BoardArrow) =>
          a.startSquare === hint.move.from && a.endSquare === hint.move.to;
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
    const played = game.tryMove(
      hint.move.from,
      hint.move.to,
      hint.move.promotion ?? undefined,
      true,
    );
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
  const walkthrough =
    walk && recent.some((ply) => ply.fenAfter === walk.fenAfter) ? walk.text : null;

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
          {game.result === null ? <ResignButton onResign={game.resign} /> : null}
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

function AnalysisView({ game, tier }: { game: TrainerGame; tier: Tier }) {
  const aids = useBoardAids(game, tier);
  const [ccaOn, setCcaOn] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [orientation, setOrientation] = useState<"white" | "black">("white");
  const analysis = game.analysis;
  const currentAnalysis = analysis?.fen === game.fen ? analysis : null;
  const brief = useMemo(
    () => (currentAnalysis ? explainPosition(tier.id, currentAnalysis) : null),
    [currentAnalysis, tier.id],
  );
  const bestMove = currentAnalysis?.lines[0]?.moves[0];
  const bestArrow: BoardArrow[] = bestMove
    ? [
        {
          startSquare: bestMove.slice(0, 2),
          endSquare: bestMove.slice(2, 4),
          color: cssVar("--arrow-best"),
        },
      ]
    : [];
  const bestMark: BoardMark[] = bestMove
    ? [{ square: bestMove.slice(2, 4), color: cssVar("--arrow-best") }]
    : [];

  const load = (fen: string) => {
    const cleaned = fen.trim().replace(/\s+/g, " ");
    const check = validateFen(cleaned);
    if (!check.ok) {
      setError(check.error ?? "That FEN is not a valid position.");
      return;
    }
    setError(null);
    setCopyError(null);
    setCopied(false);
    setDraft("");
    game.reset({ fen: cleaned });
  };

  const copyFen = async () => {
    try {
      await navigator.clipboard.writeText(game.fen);
      setCopyError(null);
      setCopied(true);
    } catch (reason) {
      setCopied(false);
      setCopyError(
        reason instanceof Error ? `Could not copy FEN: ${reason.message}` : "Could not copy FEN.",
      );
    }
  };

  useEffect(() => setCopied(false), [game.fen]);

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
          arrows={[...bestArrow, ...aids.arrows]}
          marks={[...bestMark, ...aids.marks]}
          glow={aids.glow}
        />
        <div className="flex flex-wrap gap-2 pl-12">
          <PillButton onClick={() => game.reset({ fen: DEFAULT_ANALYSIS_FEN })}>
            <Plus className="size-4 text-primary" />
            New game
          </PillButton>
          <PillButton onClick={game.undo} disabled={!game.canUndo}>
            <Undo2 className="size-4 text-primary" />
            Take back
          </PillButton>
          <PillButton onClick={() => setOrientation((o) => (o === "white" ? "black" : "white"))}>
            <ArrowLeftRight className="size-4 text-primary" />
            Flip board
          </PillButton>
          <PillButton onClick={() => void copyFen()}>
            <Copy className="size-4 text-primary" />
            {copied ? "Copied!" : "Copy FEN"}
          </PillButton>
        </div>
        {copyError ? (
          <p role="alert" className="pl-12 text-sm font-medium text-destructive">
            {copyError}
          </p>
        ) : null}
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
              <Palette className="size-4 text-primary" />
              Analysis Board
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
          {brief && currentAnalysis ? (
            <div key={currentAnalysis.fen} className="animate-rise">
              <p data-testid="verdict" className="mt-3 text-lg font-extrabold">
                {brief.verdict}
              </p>
              <p className="mt-1 text-[15px] leading-relaxed">{brief.summary}</p>
              {brief.hint ? (
                <p className="mt-3 rounded-xl bg-emerald-soft p-3 text-sm leading-relaxed">
                  {brief.hint}
                </p>
              ) : null}
              {currentAnalysis.lines.length ? (
                <div className="mt-4">
                  <h3 className="text-[11px] font-bold tracking-widest text-muted-foreground uppercase">
                    Top engine lines
                  </h3>
                  <ol data-testid="engine-lines" className="mt-2 space-y-2">
                    {currentAnalysis.lines.map((line, index) => (
                      <li
                        key={index}
                        className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-baseline gap-2"
                      >
                        <span
                          className="rounded-md bg-indigo-soft px-1.5 py-0.5 text-center font-mono text-xs font-bold text-accent-foreground"
                          aria-label={`Line ${index + 1}, evaluation ${formatEval(line.cp, line.mate)}`}
                        >
                          {index + 1}. {formatEval(line.cp, line.mate)}
                        </span>
                        <span className="truncate font-mono text-[13px]">
                          {sanLine(currentAnalysis.fen, line.moves, 8).join(" ")}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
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
        <AnalysisMoves
          plies={game.plies}
          upcoming={game.upcoming}
          busy={game.status !== "idle"}
          onGoTo={game.goTo}
        />
      </div>
    </div>
  );
}


function GameStartPanel({
  mode,
  tierId,
  onTierChange,
  onStart,
}: {
  mode: "play" | "test";
  tierId: TierId;
  onTierChange: (id: TierId) => void;
  onStart: () => void;
}) {
  const coachMode = mode === "play";

  return (
    <section className="card-surface mx-auto max-w-3xl p-5 sm:p-8">
      <div className="mx-auto max-w-xl text-center">
        <span className="bg-indigo-soft mx-auto grid size-14 place-items-center rounded-2xl text-primary">
          {coachMode ? (
            <ChessKnight className="size-7" />
          ) : (
            <Swords className="size-7" />
          )}
        </span>

        <h2 className="mt-4 text-2xl font-extrabold tracking-tight">
          {coachMode ? "Coach Mode" : "Play vs. Computer"}
        </h2>

        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {coachMode
            ? "Choose your opponent level. Your coach will guide you with hints, warnings, and explanations as you play."
            : "Choose your opponent level, then play a match without hints or warnings. Your moves will be reviewed when the game ends."}
        </p>
      </div>

      <div className="mt-8">
        <h3 className="mb-3 text-center text-xs font-bold tracking-widest text-muted-foreground uppercase">
          Choose engine level
        </h3>

        <TierPicker value={tierId} onChange={onTierChange} />
      </div>

      <button
        type="button"
        onClick={onStart}
        className="bg-brand mt-7 flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-extrabold text-primary-foreground shadow-glow transition-transform hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden"
      >
        <Swords className="size-4" />
        {coachMode ? "Start Coach Game" : "Start Match"}
      </button>
    </section>
  );
}

export default function Trainer({ mode }: { mode: TrainerMode }) {
  const [saved] = useState(loadStats);
  const [tierId, setTierId] = useState<TierId>(saved.tier);
  const [graded, setGraded] = useState<SavedMove[]>(saved.moves);
  const [games, setGames] = useState<SavedGame[]>(saved.games);

  const [coachStarted, setCoachStarted] = useState(false);
  const [testStarted, setTestStarted] = useState(false);

  const recordedGames = useRef(new Set<string>());
  const tier = getTier(tierId);

  useEffect(() => {
    saveStats({ tier: tierId, moves: graded, games });
  }, [tierId, graded, games]);

  const record = useCallback(
    (review: MoveReview) => {
      setGraded((list) =>
        [
          ...list,
          {
            quality: review.quality,
            accuracy: review.accuracy,
            tier: tierId,
            cpLoss: review.cpLoss,
            san: review.san,
            fen: review.fenBefore,
            ...(review.betterMove ? { better: review.betterMove.san } : {}),
          },
        ].slice(-MAX_SAVED_MOVES),
      );
    },
    [tierId],
  );

  const play = useTrainerGame({
    versusCoach: true,
    tier,
    warn: true,
    onReview: record,
  });

  const test = useTrainerGame({
    versusCoach: true,
    tier,
    onReview: record,
  });

  const analysis = useTrainerGame({
    versusCoach: false,
    tier,
    initialFen: DEFAULT_ANALYSIS_FEN,
  });

  const playGameId = play.gameId;
  const playOutcome = play.outcome;
  const testGameId = test.gameId;
  const testOutcome = test.outcome;

  useEffect(() => {
    const finished: {
      mode: GameMode;
      gameId: number;
      outcome: TrainerGame["outcome"];
    }[] = [
      { mode: "coach", gameId: playGameId, outcome: playOutcome },
      { mode: "test", gameId: testGameId, outcome: testOutcome },
    ];

    for (const { mode: gameMode, gameId, outcome } of finished) {
      if (!outcome) continue;

      const key = `${gameMode}:${gameId}`;
      if (recordedGames.current.has(key)) continue;

      recordedGames.current.add(key);

      setGames((list) =>
        [...list, { outcome, mode: gameMode, tier: tierId }].slice(
          -MAX_SAVED_GAMES,
        ),
      );
    }
  }, [playGameId, playOutcome, testGameId, testOutcome, tierId]);

  const startCoachGame = () => {
    play.reset();
    setCoachStarted(true);
  };

  const startTestGame = () => {
    test.reset();
    setTestStarted(true);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BoardThemePicker />
      </div>

      {mode === "play" && !coachStarted ? (
        <GameStartPanel
          mode="play"
          tierId={tierId}
          onTierChange={setTierId}
          onStart={startCoachGame}
        />
      ) : null}

      {mode === "play" && coachStarted ? (
        <PlayView game={play} tier={tier} />
      ) : null}

      {mode === "test" && !testStarted ? (
        <GameStartPanel
          mode="test"
          tierId={tierId}
          onTierChange={setTierId}
          onStart={startTestGame}
        />
      ) : null}

      {mode === "test" && testStarted ? (
        <TestView game={test} tier={tier} />
      ) : null}

      {mode === "analysis" ? (
        <AnalysisView game={analysis} tier={tier} />
      ) : null}

      {mode === "stats" ? (
        <StatsPanel
          moves={graded}
          games={games}
          tier={tier}
          onReset={() => {
            setGraded([]);
            setGames([]);
          }}
        />
      ) : null}
    </div>
  );
}

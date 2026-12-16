import { Chess } from "chess.js";
import {
  ArrowLeftRight,
  CircleAlert,
  ClipboardList,
  LoaderCircle,
  Plus,
  Swords,
  Trophy,
} from "lucide-react";
import { useMemo, useState } from "react";

import type { TrainerGame } from "@/hooks/use-trainer-game";
import {
  moveLabel,
  summarizeGame,
  type GameSummary,
  type ReviewedMove,
} from "@/lib/chess/game-review";
import { QUALITIES, QUALITY_LABEL } from "@/lib/chess/quality";
import type { Tier } from "@/lib/chess/tiers";

import { Board, type BoardArrow, type BoardMark } from "./Board";
import { MoveList, PillButton, ResignButton } from "./parts";
import { QUALITY_STYLE, QUALITY_SYMBOL, cssVar } from "./quality-style";

function MatchCard({
  game,
  tier,
  reviewing,
}: {
  game: TrainerGame;
  tier: Tier;
  reviewing: boolean;
}) {
  const side = game.playerColor === "w" ? "White" : "Black";
  const busy = game.status !== "idle";
  return (
    <section className="card-surface p-5" aria-live="polite">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-xs font-bold tracking-widest text-muted-foreground uppercase">
          <Swords className="size-4 text-primary" />
          Rated match
        </h2>
        <span className="rounded-full bg-indigo-soft px-2.5 py-1 text-[11px] font-semibold text-accent-foreground">
          {tier.name} · {tier.range}
        </span>
      </div>
      {game.engineError ? (
        <p className="mt-4 flex gap-2 rounded-xl bg-muted p-3 text-sm">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
          <span>{game.engineError}. Start a new match to try again.</span>
        </p>
      ) : null}
      {game.result ? (
        <p
          data-testid="match-result"
          className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-soft p-3 text-sm font-semibold"
        >
          <Trophy className="size-4 shrink-0 text-emerald" />
          {game.result}
        </p>
      ) : (
        <p
          data-testid="match-status"
          className="mt-4 flex items-center gap-2 text-[15px] leading-relaxed"
        >
          {busy ? <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" /> : null}
          {reviewing
            ? "Match paused for review."
            : busy
              ? "Stockfish is thinking…"
              : `Your move — you play ${side}.`}
        </p>
      )}
      {!reviewing ? (
        <p className="mt-2 text-sm text-muted-foreground">
          No hints, no warnings, no take-backs. Your moves are graded quietly and shown in the
          review.
        </p>
      ) : null}
    </section>
  );
}

function ReviewList({
  title,
  empty,
  items,
  focus,
  onFocus,
}: {
  title: string;
  empty: string;
  items: ReviewedMove[];
  focus: number | null;
  onFocus: (ply: number | null) => void;
}) {
  return (
    <div className="mt-5">
      <h3 className="text-[11px] font-bold tracking-widest text-muted-foreground uppercase">
        {title} · {items.length}
      </h3>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {items.map((item) => {
            const on = focus === item.ply;
            const { review } = item;
            return (
              <li key={item.ply}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => onFocus(on ? null : item.ply)}
                  className={`w-full rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden ${
                    on ? "border-primary bg-indigo-soft" : "border-border bg-card hover:border-sky"
                  }`}
                >
                  <span className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                    <span className="truncate font-mono text-sm font-semibold">
                      {moveLabel(item)}
                    </span>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${QUALITY_STYLE[review.quality].badge}`}
                    >
                      <span className="font-mono">{QUALITY_SYMBOL[review.quality]}</span>
                      {QUALITY_LABEL[review.quality]}
                    </span>
                  </span>
                  {review.betterMove ? (
                    <span className="mt-1 block text-xs text-muted-foreground">
                      Better was{" "}
                      <span className="font-mono font-semibold text-emerald">
                        {review.betterMove.san}
                      </span>
                    </span>
                  ) : null}
                  {on ? (
                    <span className="mt-2 block text-sm leading-relaxed">{review.explanation}</span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function GameReview({
  summary,
  focus,
  onFocus,
}: {
  summary: GameSummary;
  focus: number | null;
  onFocus: (ply: number | null) => void;
}) {
  return (
    <section data-testid="game-review" className="card-surface animate-rise p-5">
      <h2 className="flex items-center gap-2 text-xs font-bold tracking-widest text-muted-foreground uppercase">
        <ClipboardList className="size-4 text-primary" />
        Post-game review
      </h2>
      {summary.moves === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Play a move or two and your review appears here.
        </p>
      ) : (
        <>
          <div className="mt-3 flex items-baseline gap-2">
            <span
              data-testid="review-accuracy"
              className="text-brand text-4xl font-extrabold tabular-nums"
            >
              {summary.accuracy.toFixed(1)}%
            </span>
            <span className="text-sm text-muted-foreground">
              accuracy over {summary.moves} {summary.moves === 1 ? "move" : "moves"}
            </span>
          </div>
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {QUALITIES.map((quality) => (
              <li
                key={quality}
                className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold"
              >
                <span className={`size-2 rounded-full ${QUALITY_STYLE[quality].dot}`} />
                {QUALITY_LABEL[quality]}
                <span className="font-mono tabular-nums">{summary.counts[quality]}</span>
              </li>
            ))}
          </ul>
          <ReviewList
            title="Missed tactics"
            empty="You took every tactic the position offered."
            items={summary.missedTactics}
            focus={focus}
            onFocus={onFocus}
          />
          <ReviewList
            title="Key mistakes"
            empty="No serious mistakes. Well played."
            items={summary.keyMistakes}
            focus={focus}
            onFocus={onFocus}
          />
          {summary.missedTactics.length + summary.keyMistakes.length > 0 ? (
            <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span>Tap a move to see it on the board.</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1 w-4 rounded-full bg-q-best" /> what to play
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1 w-4 rounded-full bg-q-blunder" /> what you played
              </span>
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}

/** The rated match: no coach aids while playing, then a review of the player's moves. */
export function TestView({ game, tier }: { game: TrainerGame; tier: Tier }) {
  const [opened, setOpened] = useState(false);
  const [focusPly, setFocusPly] = useState<number | null>(null);
  const side = game.playerColor;
  const reviewing = opened || game.result !== null;

  const reviewed = useMemo(
    () =>
      game.plies.flatMap((ply, index): ReviewedMove[] =>
        ply.review ? [{ ply: index, review: ply.review }] : [],
      ),
    [game.plies],
  );
  const summary = useMemo(() => summarizeGame(reviewed), [reviewed]);
  const focus = reviewing ? (reviewed.find((item) => item.ply === focusPly)?.review ?? null) : null;
  const focusIndex = reviewed.findIndex((item) => item.ply === focusPly);
  const stepBoard = (direction: -1 | 1) => {
    if (!focus) {
      game.goTo(game.plies.length + direction);
      return;
    }
    const next = reviewed[focusIndex + direction];
    if (next) setFocusPly(next.ply);
    else {
      setFocusPly(null);
      game.goTo(direction < 0 ? 0 : game.plies.length);
    }
  };

  // While reviewing, the board is a picture: the focused moment, or the game as it stands.
  const shown: TrainerGame = useMemo(() => {
    if (focus) {
      return {
        ...game,
        fen: focus.fenBefore,
        turn: focus.mover,
        lastMove: null,
        inCheck: new Chess(focus.fenBefore).isCheck(),
        movable: null,
        pendingPromotion: null,
      };
    }
    return reviewing ? { ...game, movable: null, pendingPromotion: null } : game;
  }, [focus, game, reviewing]);

  const { arrows, marks } = useMemo(() => {
    const arrowList: BoardArrow[] = [];
    const markList: BoardMark[] = [];
    if (focus) {
      const played = cssVar("--arrow-threat");
      arrowList.push({ startSquare: focus.from, endSquare: focus.to, color: played });
      if (focus.betterMove) {
        const better = cssVar("--arrow-best");
        arrowList.push({
          startSquare: focus.betterMove.from,
          endSquare: focus.betterMove.to,
          color: better,
        });
        markList.push({ square: focus.betterMove.to, color: better });
      }
    }
    return { arrows: arrowList, marks: markList };
  }, [focus]);

  const restart = (playerColor = side) => {
    setOpened(false);
    setFocusPly(null);
    game.reset({ playerColor });
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="min-w-0 space-y-4">
        <Board
          game={shown}
          orientation={side === "w" ? "white" : "black"}
          arrows={arrows}
          marks={marks}
          showEval={false}
          onStep={stepBoard}
          canStepBackward={focus ? focusIndex > 0 || game.plies.length > 0 : game.canStepBackward}
          canStepForward={focus ? true : game.canStepForward}
          {...(focus ? { navigation: { current: focusIndex + 1, total: reviewed.length } } : {})}
        />
        <div className="flex flex-wrap gap-2">
          <PillButton onClick={() => restart()}>
            <Plus className="size-4 text-primary" />
            New match
          </PillButton>
          <PillButton onClick={() => restart(side === "w" ? "b" : "w")}>
            <ArrowLeftRight className="size-4 text-primary" />
            Play as {side === "w" ? "Black" : "White"}
          </PillButton>
          {game.result === null ? (
            <PillButton
              onClick={() => {
                setOpened((open) => !open);
                setFocusPly(null);
              }}
              disabled={!opened && reviewed.length === 0}
            >
              <ClipboardList className="size-4 text-primary" />
              {opened ? "Back to match" : "Review Game"}
            </PillButton>
          ) : null}
          {game.result === null ? <ResignButton onResign={game.resign} /> : null}
        </div>
      </div>
      <div className="min-w-0 space-y-4">
        <MatchCard game={game} tier={tier} reviewing={reviewing} />
        {reviewing ? <GameReview summary={summary} focus={focusPly} onFocus={setFocusPly} /> : null}
        <MoveList plies={game.plies} numbered showQuality={reviewing} />
      </div>
    </div>
  );
}

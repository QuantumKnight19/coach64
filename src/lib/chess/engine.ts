import { Chess } from "chess.js";

import type { OpponentStrength } from "./tiers";

/** One engine line. Scores are from White's point of view. */
export interface EngineLine {
  moves: string[];
  cp: number;
  /** Moves to mate, positive when White mates, null when there is no forced mate. */
  mate: number | null;
  depth: number;
}

export interface Analysis {
  fen: string;
  lines: EngineLine[];
  cp: number;
  mate: number | null;
  terminal: "checkmate" | "draw" | null;
}

const BASE_URL = import.meta.env.BASE_URL.endsWith("/")
  ? import.meta.env.BASE_URL
  : `${import.meta.env.BASE_URL}/`;
const ENGINE_URL = `${BASE_URL}stockfish/stockfish-19-lite-single.js`;
const MATE_CP = 10000;
const JOB_TIMEOUT_MS = 20000;
export const ANALYSIS_DEPTH = 13;
export const ANALYSIS_LINES = 3;

function parseInfo(line: string, whiteToMove: boolean): { index: number; line: EngineLine } | null {
  const pv = / pv (.+)$/.exec(line);
  const score = / score (cp|mate) (-?\d+)/.exec(line);
  if (!pv?.[1] || !score?.[1] || !score[2]) return null;
  const depth = Number(/ depth (\d+)/.exec(line)?.[1] ?? 0);
  const index = Number(/ multipv (\d+)/.exec(line)?.[1] ?? 1) - 1;
  const value = Number(score[2]);
  const sign = whiteToMove ? 1 : -1;
  if (score[1] === "mate") {
    const cp = (value >= 0 ? 1 : -1) * (MATE_CP - Math.abs(value));
    return { index, line: { moves: pv[1].split(" "), cp: sign * cp, mate: sign * value, depth } };
  }
  return { index, line: { moves: pv[1].split(" "), cp: sign * value, mate: null, depth } };
}

export class StockfishEngine {
  private worker: Worker;
  private listeners = new Set<(line: string) => void>();
  private chain: Promise<unknown> = Promise.resolve();
  private cache = new Map<string, Promise<Analysis>>();
  readonly ready: Promise<void>;

  constructor() {
    this.worker = new Worker(ENGINE_URL);
    this.worker.onmessage = (event: MessageEvent) => {
      const line = String(event.data);
      for (const listener of [...this.listeners]) listener(line);
    };
    this.ready = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("The engine did not start")), JOB_TIMEOUT_MS);
      this.worker.onerror = () => {
        clearTimeout(timer);
        reject(new Error("The engine could not be loaded"));
      };
      const off = this.on((line) => {
        if (line !== "uciok") return;
        clearTimeout(timer);
        off();
        resolve();
      });
      this.worker.postMessage("uci");
    });
    this.ready.catch(() => undefined);
  }

  private on(listener: (line: string) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Runs one search at a time: the engine holds a single position. */
  private enqueue<T>(job: () => Promise<T>): Promise<T> {
    const result = this.chain.then(job, job);
    this.chain = result.catch(() => undefined);
    return result;
  }

  private search(setup: string[], go: string, onInfo?: (line: string) => void): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        off();
        this.worker.postMessage("stop");
        reject(new Error("The engine took too long to answer"));
      }, JOB_TIMEOUT_MS);
      const off = this.on((line) => {
        if (line.startsWith("info ")) {
          onInfo?.(line);
        } else if (line.startsWith("bestmove")) {
          clearTimeout(timer);
          off();
          resolve(line.split(" ")[1] ?? "");
        }
      });
      for (const command of setup) this.worker.postMessage(command);
      this.worker.postMessage(go);
    });
  }

  /** Full-strength evaluation of a position, cached per position. */
  analyse(fen: string, depth = ANALYSIS_DEPTH, lines = ANALYSIS_LINES): Promise<Analysis> {
    const key = `${fen}|${depth}|${lines}`;
    const cached = this.cache.get(key);
    if (cached) return cached;
    if (this.cache.size > 300) this.cache.clear();
    const job = this.runAnalysis(fen, depth, lines);
    this.cache.set(key, job);
    job.catch(() => this.cache.delete(key));
    return job;
  }

  private async runAnalysis(fen: string, depth: number, lines: number): Promise<Analysis> {
    const chess = new Chess(fen);
    const whiteToMove = chess.turn() === "w";
    if (chess.isCheckmate()) {
      return { fen, lines: [], cp: whiteToMove ? -MATE_CP : MATE_CP, mate: 0, terminal: "checkmate" };
    }
    if (chess.isGameOver()) return { fen, lines: [], cp: 0, mate: null, terminal: "draw" };

    await this.ready;
    return this.enqueue(async () => {
      const found: EngineLine[] = [];
      await this.search(
        [
          "setoption name UCI_LimitStrength value false",
          "setoption name Skill Level value 20",
          `setoption name MultiPV value ${lines}`,
          `position fen ${fen}`,
        ],
        `go depth ${depth}`,
        (info) => {
          const parsed = parseInfo(info, whiteToMove);
          if (parsed) found[parsed.index] = parsed.line;
        },
      );
      const result = found.filter((line): line is EngineLine => Boolean(line));
      const top = result[0];
      if (!top) throw new Error("The engine returned no evaluation");
      return { fen, lines: result, cp: top.cp, mate: top.mate, terminal: null };
    });
  }

  /** Picks the coach's reply at the strength of the chosen tier, as a UCI move. */
  async play(fen: string, strength: OpponentStrength): Promise<string> {
    const legal = new Chess(fen).moves({ verbose: true });
    const random = () => {
      const move = legal[Math.floor(Math.random() * legal.length)];
      return move ? move.from + move.to + (move.promotion ?? "") : "";
    };
    if (legal.length === 0) return "";
    if (strength.kind === "skill" && Math.random() < strength.randomMoveChance) return random();

    await this.ready;
    const setup =
      strength.kind === "skill"
        ? [
            "setoption name UCI_LimitStrength value false",
            `setoption name Skill Level value ${strength.skill}`,
          ]
        : [
            "setoption name UCI_LimitStrength value true",
            `setoption name UCI_Elo value ${strength.elo}`,
          ];
    const go =
      strength.kind === "skill" ? `go depth ${strength.depth}` : `go movetime ${strength.moveTimeMs}`;
    const best = await this.enqueue(() =>
      this.search([...setup, "setoption name MultiPV value 1", `position fen ${fen}`], go),
    );
    const isLegal = legal.some((m) => m.from + m.to + (m.promotion ?? "") === best);
    return isLegal ? best : random();
  }
}

let shared: StockfishEngine | null = null;

/** Browser only: the engine runs in a Web Worker. */
export function getEngine(): StockfishEngine {
  shared ??= new StockfishEngine();
  return shared;
}

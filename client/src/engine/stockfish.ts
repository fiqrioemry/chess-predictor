import { parseInfo, type Score, type Wdl } from "./prediction";

export interface AnalysisOptions {
  depth: number; // max search depth
  movetimeMs: number; // max search time
  multipv?: number; // number of lines (candidate moves) to report; default 1
}

/** One candidate line (UCI "multipv" index), scores from the side-to-move perspective. */
export interface LineInfo {
  multipv: number;
  depth: number;
  score: Score;
  wdl?: Wdl;
  pv: string[];
}

export interface AnalysisUpdate {
  /** The position this analysis belongs to; consumers must ignore it if the board has moved on. */
  fen: string;
  depth: number;
  score: Score; // best line (multipv 1)
  wdl?: Wdl;
  pv: string[];
  lines: LineInfo[]; // all candidate lines, sorted by multipv
  done: boolean;
  bestmove?: string;
}

/** Coalesce bursts of info lines (one per candidate move per depth) into few UI updates. */
const UPDATE_INTERVAL_MS = 120;

const ENGINE_URL = `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`;

/**
 * Thin UCI client around the official Stockfish WASM build running in a Web
 * Worker. One search at a time; starting a new one stops the previous search
 * and ignores its late output.
 */
export class StockfishEngine {
  private worker: Worker;
  private listeners = new Set<(line: string) => void>();
  private ready: Promise<void>;
  private searchId = 0;
  /** Searches started with `go` whose `bestmove` has not arrived yet. */
  private running = 0;

  constructor(url: string = ENGINE_URL) {
    this.worker = new Worker(url);
    this.worker.onmessage = (e: MessageEvent) => {
      const line = typeof e.data === "string" ? e.data : String(e.data);
      // Count before notifying listeners so they see the up-to-date value.
      if (line.startsWith("bestmove")) this.running = Math.max(0, this.running - 1);
      for (const l of [...this.listeners]) l(line);
    };
    this.ready = this.handshake();
  }

  private send(cmd: string) {
    this.worker.postMessage(cmd);
  }

  private waitFor(pred: (line: string) => boolean): Promise<string> {
    return new Promise((resolve) => {
      const fn = (line: string) => {
        if (pred(line)) {
          this.listeners.delete(fn);
          resolve(line);
        }
      };
      this.listeners.add(fn);
    });
  }

  private async handshake() {
    const uciok = this.waitFor((l) => l === "uciok");
    this.send("uci");
    await uciok;
    this.send("setoption name UCI_ShowWDL value true");
    const ok = this.waitFor((l) => l === "readyok");
    this.send("isready");
    await ok;
  }

  whenReady() {
    return this.ready;
  }

  /** Stops any running search. Its onUpdate callback will not fire again. */
  stop() {
    this.searchId++;
    this.send("stop");
  }

  /**
   * Analyse a FEN. Resolves when the search ends (or is superseded).
   * Scores are from the side-to-move perspective, as in UCI.
   */
  async analyse(
    fen: string,
    opts: AnalysisOptions,
    onUpdate: (u: AnalysisUpdate) => void,
  ): Promise<void> {
    await this.ready;
    const id = ++this.searchId;
    // A stopped search still emits its `bestmove` later, and `readyok` does NOT wait for it.
    // Sending `go` before that arrives would let the old bestmove end the new search, so wait
    // until every earlier search has reported.
    this.send("stop");
    while (this.running > 0) {
      await this.waitFor((l) => l.startsWith("bestmove"));
      if (id !== this.searchId) return;
    }
    if (id !== this.searchId) return;

    const lines = new Map<number, LineInfo>();
    const snapshot = (done: boolean, bestmove?: string): AnalysisUpdate | null => {
      const sorted = [...lines.values()].sort((x, y) => x.multipv - y.multipv);
      const top = sorted[0];
      if (!top) return null;
      return { fen, depth: top.depth, score: top.score, wdl: top.wdl, pv: top.pv, lines: sorted, done, bestmove };
    };
    let timer: ReturnType<typeof setTimeout> | null = null;
    const flush = () => {
      timer = null;
      if (id !== this.searchId) return;
      const u = snapshot(false);
      if (u) onUpdate(u);
    };
    const done = new Promise<void>((resolve) => {
      const fn = (line: string) => {
        if (id !== this.searchId) {
          if (timer) clearTimeout(timer);
          this.listeners.delete(fn);
          return resolve();
        }
        if (line.startsWith("bestmove")) {
          if (timer) clearTimeout(timer);
          this.listeners.delete(fn);
          const u = snapshot(true, line.split(/\s+/)[1]);
          if (u) onUpdate(u);
          return resolve();
        }
        const info = parseInfo(line);
        if (info?.score) {
          const mpv = info.multipv ?? 1;
          lines.set(mpv, { multipv: mpv, depth: info.depth ?? 0, score: info.score, wdl: info.wdl, pv: info.pv ?? [] });
          if (!timer) timer = setTimeout(flush, UPDATE_INTERVAL_MS);
        }
      };
      this.listeners.add(fn);
    });

    this.send(`setoption name MultiPV value ${Math.max(1, opts.multipv ?? 1)}`);
    this.send(`position fen ${fen}`);
    this.running++;
    this.send(`go depth ${opts.depth} movetime ${opts.movetimeMs}`);
    await done;
  }

  terminate() {
    this.searchId++;
    this.listeners.clear();
    this.worker.terminate();
  }
}

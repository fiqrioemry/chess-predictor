/**
 * Prediction scoring module: converts a Stockfish evaluation into three
 * outcome probabilities (White wins / Draw / Black wins).
 */

export type Score =
  | { kind: "cp"; value: number } // centipawns, side-to-move perspective
  | { kind: "mate"; value: number }; // moves to mate, +ve = side to move mates

export interface Wdl {
  win: number; // per-mille, side-to-move perspective
  draw: number;
  loss: number;
}

export interface Prediction {
  white: number; // 0..1
  draw: number;
  black: number;
  /** Centipawns from White's perspective (mate mapped to +-10000). */
  whiteCp: number;
  label: "White" | "Draw" | "Black";
}

const MATE_CP = 10000;

/** Logistic model: win probability from centipawns (Lichess-style curve). */
export function winChance(cp: number): number {
  return 1 / (1 + Math.exp(-0.00368208 * cp));
}

/** Fallback when the engine gives no WDL: derive a draw share from |cp|. */
function fromCentipawns(cp: number): { win: number; draw: number; loss: number } {
  const w = winChance(cp);
  // Draws are most likely near equality and fade as the eval grows.
  const draw = 0.5 * Math.exp(-Math.abs(cp) / 250);
  const win = w * (1 - draw);
  return { win, draw, loss: 1 - win - draw };
}

/** Win/draw/loss (0..1) from the side-to-move's perspective. */
export function outcomeForMover(score: Score, wdl?: Wdl): { win: number; draw: number; loss: number } {
  if (score.kind === "mate") {
    const winning = score.value > 0;
    return { win: winning ? 1 : 0, draw: 0, loss: winning ? 0 : 1 };
  }
  if (wdl && wdl.win + wdl.draw + wdl.loss > 0) {
    const t = wdl.win + wdl.draw + wdl.loss;
    return { win: wdl.win / t, draw: wdl.draw / t, loss: wdl.loss / t };
  }
  return fromCentipawns(score.value);
}

/** Mover's expected score in 0..1 (win + draw/2). Equal positions read ~0.5. */
export function expectedScore(score: Score, wdl?: Wdl): number {
  const o = outcomeForMover(score, wdl);
  return o.win + o.draw / 2;
}

export function predict(score: Score, sideToMove: "w" | "b", wdl?: Wdl): Prediction {
  const cp = score.kind === "mate" ? Math.sign(score.value || 1) * MATE_CP : score.value;
  const stm = outcomeForMover(score, wdl);
  const white = sideToMove === "w" ? stm.win : stm.loss;
  const black = sideToMove === "w" ? stm.loss : stm.win;
  const whiteCp = sideToMove === "w" ? cp : -cp;
  const draw = stm.draw;
  const label = white >= draw && white >= black ? "White" : black >= draw ? "Black" : "Draw";
  return { white, draw, black, whiteCp, label };
}

/** Parse the score/wdl part of a UCI "info" line. */
export function parseInfo(line: string): {
  depth?: number;
  score?: Score;
  wdl?: Wdl;
  pv?: string[];
  multipv?: number;
} | null {
  if (!line.startsWith("info ") || !line.includes(" score ")) return null;
  const t = line.split(/\s+/);
  const out: ReturnType<typeof parseInfo> = {};
  for (let i = 1; i < t.length; i++) {
    switch (t[i]) {
      case "depth": out.depth = Number(t[++i]); break;
      case "multipv": out.multipv = Number(t[++i]); break;
      case "score": {
        const kind = t[++i];
        const value = Number(t[++i]);
        if (kind === "cp" || kind === "mate") out.score = { kind, value };
        break;
      }
      case "wdl": out.wdl = { win: Number(t[++i]), draw: Number(t[++i]), loss: Number(t[++i]) }; break;
      case "pv": out.pv = t.slice(i + 1); i = t.length; break;
    }
  }
  return out.score ? out : null;
}

// Estimated accuracy per side, in the style of chess.com / Lichess "accuracy": every move is scored by
// how much win chance it gave up, then the moves are averaged. chess.com's exact formula is not public,
// so this uses Lichess's published one on our own win chances. It is an estimate, not chess.com's number.
//
// Win chance is White's expected score (win + draw/2) in 0..100, the same scale the suggestions use.

export interface MoveEval {
  color: "w" | "b";
  /** White's win chance in the position before / after this move; undefined when not analysed (yet). */
  before?: number;
  after?: number;
}

export interface Accuracy {
  /** 0..100, or null while that side has no analysed move. */
  w: number | null;
  b: number | null;
}

/** Positions are keyed by the first four FEN fields, so transpositions and repeated positions share one eval. */
export const positionKey = (fen: string) => fen.split(" ").slice(0, 4).join(" ");

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Accuracy of one move (0..100) from the win-chance points it lost (Lichess curve, +1 uncertainty bonus). */
export function moveAccuracy(loss: number): number {
  return clamp(103.1668 * Math.exp(-0.04354 * Math.max(0, loss)) - 3.1669 + 1, 0, 100);
}

function stdDev(xs: number[]): number {
  if (xs.length < 2) return 0;
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
}

// A harmonic mean collapses to 0 on a single 0, so very low move accuracies are floored here.
const HARMONIC_FLOOR = 1;

/**
 * Accuracy of each side over the moves played so far. Per side it is the mean of
 *  - the volatility-weighted mean of the move accuracies (moves in sharp, swingy stretches count more), and
 *  - their harmonic mean (a few bad moves pull the score down harder than an arithmetic mean would).
 * Moves whose position before or after has no eval are skipped; a side with none gets null.
 */
export function gameAccuracy(moves: MoveEval[]): Accuracy {
  const n = moves.length;
  // Win chance after every ply, starting with the position before move 1; gaps are dropped inside a window.
  const series: (number | undefined)[] = moves.map((m, i) => m.before ?? moves[i - 1]?.after);
  series.push(moves[n - 1]?.after);
  const size = clamp(Math.floor(n / 10), 2, 8);

  const weightAt = (i: number) => {
    const start = clamp(i - size + 2, 0, Math.max(0, series.length - size));
    const window = series.slice(start, start + size).filter((v): v is number => v !== undefined);
    return clamp(stdDev(window), 0.5, 12);
  };

  const side = (color: "w" | "b"): number | null => {
    const items: { acc: number; weight: number }[] = [];
    moves.forEach((m, i) => {
      if (m.color !== color || m.before === undefined || m.after === undefined) return;
      const mover = (white: number) => (color === "w" ? white : 100 - white);
      items.push({ acc: moveAccuracy(mover(m.before) - mover(m.after)), weight: weightAt(i) });
    });
    if (!items.length) return null;
    const weightSum = items.reduce((a, it) => a + it.weight, 0);
    const weighted = items.reduce((a, it) => a + it.acc * it.weight, 0) / weightSum;
    const harmonic = items.length / items.reduce((a, it) => a + 1 / Math.max(it.acc, HARMONIC_FLOOR), 0);
    return clamp((weighted + harmonic) / 2, 0, 100);
  };

  return { w: side("w"), b: side("b") };
}

import { expectedScore } from "./prediction.ts";
import type { LineInfo } from "./stockfish";

export type MoveClassId = "book" | "great" | "excellent" | "miss";

export interface MoveClass {
  id: MoveClassId;
  label: string;
  /** One line shown under the label in the panel (a book move shows its opening name instead). */
  hint: string;
  /** Short mark drawn on the arrow and in the panel badge. */
  symbol: string;
  color: string;
  textColor: string;
}

// Win-chance points (0..100, mover's expected score) a move gives up compared with the best move.
/** A "great" move beats every alternative by at least this much: the critical / only good move. */
export const GREAT_MIN_GAP = 10;
export const EXCELLENT_MAX_LOSS = 5;
/** A "miss" needs something to miss: the best move must offer at least this win chance. */
export const MISS_MIN_BEST = 60;
/** A miss gives up more than EXCELLENT_MAX_LOSS and at most this much; worse moves are not suggested. */
export const MISS_MAX_LOSS = 20;
// Guards the boundaries above against floating-point noise (70 - 60 must count as exactly 10).
const EPS = 1e-9;

/** The classes, in the order the panel lists them. Defined once; the UI only reads this. */
export const MOVE_CLASSES: MoveClass[] = [
  { id: "book", label: "Book", hint: "Opening theory", symbol: "≡", color: "#a88865", textColor: "#fff" },
  { id: "great", label: "Great", hint: "Stands out from every alternative", symbol: "!", color: "#5c8bb0", textColor: "#fff" },
  { id: "excellent", label: "Excellent", hint: `Within ${EXCELLENT_MAX_LOSS}% of the best`, symbol: "✓", color: "#96bc4b", textColor: "#1c1e21" },
  { id: "miss", label: "Miss", hint: "Throws away a winning chance", symbol: "✕", color: "#ee6b6e", textColor: "#fff" },
];

export interface Suggestion {
  kind: MoveClass;
  from: string;
  to: string;
  promotion?: string;
  /** Mover's expected score after this move, 0..100 (win + draw/2). Used for ranking, not shown. */
  pct: number;
  /** Win-chance points lost versus the best move (0 for the best move). */
  loss: number;
  /** Opening name, for book moves. */
  opening?: string;
}

/**
 * Picks at most one move per class from a MultiPV search (scores relative to the side to move).
 * `bookMoves` maps the first four chars of each theory move in this position to its opening name.
 *
 *  - book:      the book move with the highest win chance. Book moves are only ever offered as Book.
 *  - great:     the best move overall, if it is not a book move and beats the runner-up by GREAT_MIN_GAP.
 *  - excellent: the best remaining move within EXCELLENT_MAX_LOSS of the best (so the top move itself,
 *               when it is neither book nor great).
 *  - miss:      only when the best move offers >= MISS_MIN_BEST; the best remaining move that gives up
 *               more than EXCELLENT_MAX_LOSS but at most MISS_MAX_LOSS.
 *
 * A class with no such move is absent, so 0 to 4 suggestions come back in MOVE_CLASSES order. When
 * only theory is available you get just the book move. Several promotions of one pawn to the same
 * square count once, with the best piece.
 */
export function pickSuggestions(lines: LineInfo[], bookMoves: ReadonlyMap<string, string> = new Map()): Suggestion[] {
  const byMove = new Map<string, { mv: string; pct: number }>();
  for (const l of lines) {
    const mv = l.pv[0];
    if (!mv || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(mv)) continue;
    const pct = expectedScore(l.score, l.wdl) * 100;
    const key = mv.slice(0, 4);
    const prev = byMove.get(key);
    if (!prev || pct > prev.pct) byMove.set(key, { mv, pct });
  }

  const ranked = [...byMove.entries()].sort((a, b) => b[1].pct - a[1].pct);
  if (!ranked.length) return [];
  const topPct = ranked[0][1].pct;
  const all = ranked.map(([key, c]) => ({ ...c, loss: topPct - c.pct, opening: bookMoves.get(key) }));

  // Sorted by win chance, so the first match is the strongest move inside each band.
  const book = all.find((c) => c.opening !== undefined);
  const pool = all.filter((c) => c.opening === undefined);
  const great = pool[0] === all[0] && all.length > 1 && all[0].pct - all[1].pct >= GREAT_MIN_GAP - EPS ? pool[0] : undefined;
  const excellent = pool.find((c) => c !== great && c.loss <= EXCELLENT_MAX_LOSS + EPS);
  const miss =
    topPct >= MISS_MIN_BEST - EPS
      ? pool.find((c) => c !== great && c !== excellent && c.loss > EXCELLENT_MAX_LOSS + EPS && c.loss <= MISS_MAX_LOSS + EPS)
      : undefined;

  const found: Record<MoveClassId, (typeof all)[number] | undefined> = { book, great, excellent, miss };
  return MOVE_CLASSES.flatMap((kind) => {
    const c = found[kind.id];
    return c ? [{ kind, from: c.mv.slice(0, 2), to: c.mv.slice(2, 4), promotion: c.mv[4], pct: c.pct, loss: c.loss, opening: c.opening }] : [];
  });
}

import { expectedScore } from "./prediction.ts";
import type { LineInfo } from "./stockfish";

export type MoveClassId = "best" | "excellent" | "blunder" | "miss";

export interface MoveClass {
  id: MoveClassId;
  label: string;
  /** One line shown under the label in the panel. */
  hint: string;
  /** Short mark drawn on the arrow and in the panel badge. */
  symbol: string;
  color: string;
  textColor: string;
}

// Win-chance points (0..100, mover's expected score) a move gives up compared with the best move.
export const EXCELLENT_MAX_LOSS = 5;
/** A "miss" needs something to miss: the best move must offer at least this win chance. */
export const MISS_MIN_BEST = 60;
/** Losing more than this is a blunder; a loss above EXCELLENT_MAX_LOSS up to here is a miss. */
export const BLUNDER_MIN_LOSS = 20;

/** The four options, in the order the panel lists them. Defined once; the UI only reads this. */
export const MOVE_CLASSES: MoveClass[] = [
  { id: "best", label: "Best", hint: "Top engine move", symbol: "★", color: "#81b64c", textColor: "#fff" },
  { id: "excellent", label: "Excellent", hint: `Within ${EXCELLENT_MAX_LOSS}% of the best`, symbol: "!", color: "#96bc4b", textColor: "#1c1e21" },
  { id: "blunder", label: "Blunder", hint: `Loses over ${BLUNDER_MIN_LOSS}% win chance`, symbol: "??", color: "#ca3431", textColor: "#fff" },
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
}

/**
 * Picks one move per class from a MultiPV search (scores relative to the side to move):
 *  - best:      the highest win chance.
 *  - excellent: the best of the rest within EXCELLENT_MAX_LOSS of the best.
 *  - miss:      only when the best move offers >= MISS_MIN_BEST; the best of the rest that gives up
 *               more than EXCELLENT_MAX_LOSS but at most BLUNDER_MIN_LOSS.
 *  - blunder:   the best of the rest that gives up more than BLUNDER_MIN_LOSS ("the tempting one").
 * A class with no such move is simply absent, so 1 to 4 suggestions come back, in MOVE_CLASSES order.
 * Several promotions of one pawn to the same square count once, with the best piece.
 */
export function pickSuggestions(lines: LineInfo[]): Suggestion[] {
  const byMove = new Map<string, { mv: string; pct: number }>();
  for (const l of lines) {
    const mv = l.pv[0];
    if (!mv || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(mv)) continue;
    const pct = expectedScore(l.score, l.wdl) * 100;
    const key = mv.slice(0, 4);
    const prev = byMove.get(key);
    if (!prev || pct > prev.pct) byMove.set(key, { mv, pct });
  }

  const ranked = [...byMove.values()].sort((a, b) => b.pct - a.pct);
  const top = ranked[0];
  if (!top) return [];
  // `rest` is sorted by win chance, so the first match is the smallest loss inside the band.
  const rest = ranked.slice(1).map((c) => ({ ...c, loss: top.pct - c.pct }));

  const found: Record<MoveClassId, { mv: string; pct: number; loss: number } | undefined> = {
    best: { ...top, loss: 0 },
    excellent: rest.find((c) => c.loss <= EXCELLENT_MAX_LOSS),
    miss: top.pct >= MISS_MIN_BEST ? rest.find((c) => c.loss > EXCELLENT_MAX_LOSS && c.loss <= BLUNDER_MIN_LOSS) : undefined,
    blunder: rest.find((c) => c.loss > BLUNDER_MIN_LOSS),
  };

  return MOVE_CLASSES.flatMap((kind) => {
    const c = found[kind.id];
    return c ? [{ kind, from: c.mv.slice(0, 2), to: c.mv.slice(2, 4), promotion: c.mv[4], pct: c.pct, loss: c.loss }] : [];
  });
}

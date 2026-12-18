import type { Chess, Color, PieceSymbol } from "chess.js";

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
// Most valuable first, as chess.com lists them.
const ORDER: PieceSymbol[] = ["q", "r", "b", "n", "p"];

export interface Material {
  /** Pieces each side has captured, sorted by value (so `w` holds black pieces). */
  captured: Record<Color, PieceSymbol[]>;
  /** Material points White leads by on the board (negative = Black leads). */
  diff: number;
}

/** Display-only material summary. Rules and legality stay in chess.js. */
export function material(game: Chess): Material {
  const captured: Record<Color, PieceSymbol[]> = { w: [], b: [] };
  for (const m of game.history({ verbose: true })) {
    if (m.captured) captured[m.color].push(m.captured);
  }
  for (const c of ["w", "b"] as const) captured[c].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));

  // Points on the board (not just captures) so promotions are counted correctly.
  let diff = 0;
  for (const row of game.board()) {
    for (const p of row) if (p) diff += (p.color === "w" ? 1 : -1) * VALUE[p.type];
  }
  return { captured, diff };
}

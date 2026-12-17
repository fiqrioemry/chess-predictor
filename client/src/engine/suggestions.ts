import { expectedScore } from "./prediction.ts";
import type { LineInfo } from "./stockfish";

export type TierId = "low" | "medium" | "high";

export interface Tier {
  id: TierId;
  label: string;
  range: string;
  test: (pct: number) => boolean;
  color: string;
  textColor: string;
}

// Ordered from lowest to highest chance. Tiers only describe (and colour) a move's chance; they
// do not select moves. The low tier has no floor: when the side to move is already lost, its
// best defence (a few %) still gets a colour.
export const TIERS: Tier[] = [
  { id: "low", label: "Low", range: "≤30%", test: (p) => p <= 30, color: "#e03131", textColor: "#fff" },
  { id: "medium", label: "Medium", range: ">30–65%", test: (p) => p > 30 && p <= 65, color: "#f59f00", textColor: "#1c1e21" },
  { id: "high", label: "High", range: ">65–100%", test: (p) => p > 65, color: "#2f9e44", textColor: "#fff" },
];

/** The side panel always offers this many options (fewer only if the position has fewer legal moves). */
export const OPTION_COUNT = 3;

export type Rank = 1 | 2 | 3;

export interface Suggestion {
  /** 1 = highest chance of winning, 3 = lowest of the three. */
  rank: Rank;
  /** Chance band of this move's own win chance; drives the colour. */
  tier: Tier;
  from: string;
  to: string;
  promotion?: string;
  pct: number; // 0..100, mover's expected score (win + draw/2)
}

export function tierFor(pct: number): Tier {
  return TIERS.find((t) => t.test(pct)) ?? TIERS[TIERS.length - 1];
}

/**
 * The three best moves ranked by the mover's chance of winning (expected score).
 * Several promotions of one pawn to the same square count once, with the best piece.
 * `lines` come from a MultiPV search, scores relative to the side to move.
 */
export function pickSuggestions(lines: LineInfo[]): Suggestion[] {
  const best = new Map<string, { mv: string; pct: number }>();
  for (const l of lines) {
    const mv = l.pv[0];
    if (!mv || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(mv)) continue;
    const pct = expectedScore(l.score, l.wdl) * 100;
    const key = mv.slice(0, 4);
    const prev = best.get(key);
    if (!prev || pct > prev.pct) best.set(key, { mv, pct });
  }

  return [...best.values()]
    .sort((a, b) => b.pct - a.pct)
    .slice(0, OPTION_COUNT)
    .map((c, i) => ({
      rank: (i + 1) as Rank,
      tier: tierFor(c.pct),
      from: c.mv.slice(0, 2),
      to: c.mv.slice(2, 4),
      promotion: c.mv[4],
      pct: c.pct,
    }));
}

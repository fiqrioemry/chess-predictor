import type { Move } from "chess.js";
import { useMemo, useState } from "react";
import { gameAccuracy, positionKey, type Accuracy } from "@/engine/accuracy";

/**
 * Estimated accuracy of White and Black for the moves in `history` (chess.js verbose history).
 *
 * `whitePct` is White's win chance (0..100) in the current position `fen`, or null while the analysis is
 * not steady yet. Each settled value is remembered per position, so a move is scored from the eval of the
 * position before it and the eval of the position after it; undo and transpositions reuse what is known.
 */
export function useAccuracy(history: Move[], fen: string, whitePct: number | null): Accuracy {
  const [evals, setEvals] = useState<ReadonlyMap<string, number>>(() => new Map());
  const key = positionKey(fen);

  // Derived state: record the eval during render (React re-renders at once), so the accuracy below is
  // never one analysis behind. The guard stops it from looping.
  if (whitePct !== null && evals.get(key) !== whitePct) setEvals(new Map(evals).set(key, whitePct));

  return useMemo(
    () =>
      gameAccuracy(
        history.map((m) => ({
          color: m.color,
          before: evals.get(positionKey(m.before)),
          after: evals.get(positionKey(m.after)),
        })),
      ),
    [history, evals],
  );
}

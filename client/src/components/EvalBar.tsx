interface Props {
  /** White's share of the bar, 0..1 (expected score). */
  white: number;
  /** Centipawns from White's perspective; undefined while there is no analysis. */
  cp?: number;
  /** Black at the bottom instead of White. */
  flipped: boolean;
  pending: boolean;
}

function label(cp: number) {
  if (Math.abs(cp) >= 9000) return cp > 0 ? "1-0" : "0-1";
  const v = (Math.abs(cp) / 100).toFixed(1);
  return cp > 0 ? `+${v}` : cp < 0 ? `-${v}` : "0.0";
}

/** Vertical evaluation bar, like chess.com's analysis board. */
export function EvalBar({ white, cp, flipped, pending }: Props) {
  const pct = Math.max(2, Math.min(98, white * 100));
  const whiteLeads = (cp ?? 0) >= 0;
  // The number sits at the end of the bar belonging to the side that is ahead.
  const atBottom = whiteLeads !== flipped;
  return (
    <div
      className={`evalbar ${flipped ? "flipped" : ""} ${pending ? "pending" : ""}`}
      role="img"
      aria-label={cp === undefined ? "Evaluation pending" : `Evaluation ${label(cp)} for White`}
    >
      <div className="evalbar-white" style={{ height: `${pct}%` }} />
      {cp !== undefined && (
        <span className={`evalbar-num ${whiteLeads ? "w" : "b"} ${atBottom ? "bottom" : "top"}`}>{label(cp)}</span>
      )}
    </div>
  );
}

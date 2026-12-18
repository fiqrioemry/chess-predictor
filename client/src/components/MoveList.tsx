import { useEffect, useRef } from "react";

/** Two-column move table (move number, White, Black), scrolled to the latest move. */
export function MoveList({ moves }: { moves: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [moves.length]);

  if (!moves.length) {
    return <p className="empty">No moves yet. Move a piece on the board to start.</p>;
  }

  const rows: [string, string?][] = [];
  for (let i = 0; i < moves.length; i += 2) rows.push([moves[i], moves[i + 1]]);
  const lastIndex = moves.length - 1;

  return (
    <div className="movelist" ref={ref}>
      <ol>
        {rows.map(([w, b], i) => (
          <li key={i}>
            <span className="mno">{i + 1}.</span>
            <span className={`mv ${i * 2 === lastIndex ? "now" : ""}`}>{w}</span>
            <span className={`mv ${i * 2 + 1 === lastIndex ? "now" : ""}`}>{b}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

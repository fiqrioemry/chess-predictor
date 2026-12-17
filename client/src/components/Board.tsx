import type { Chess, Square } from "chess.js";
import type { Rank, Suggestion } from "../engine/suggestions";

const GLYPH: Record<string, string> = {
  wp: "♙", wn: "♘", wb: "♗", wr: "♖", wq: "♕", wk: "♔",
  bp: "♟", bn: "♞", bb: "♝", br: "♜", bq: "♛", bk: "♚",
};
const FILES = "abcdefgh";

interface Props {
  game: Chess;
  selected: Square | null;
  targets: Square[];
  lastMove?: { from: string; to: string };
  /** Increments with every move; re-triggers the slide animation of the moved piece. */
  moveKey: number;
  animate: boolean;
  onSquare: (sq: Square) => void;
  suggestions?: Suggestion[];
  /** Option being hovered in the side panel; other arrows are dimmed. */
  activeRank?: Rank | null;
  /** Black at the bottom instead of White. Display only: the position is never touched. */
  flipped?: boolean;
}

// Top-left corner of a square in a 0..8 viewBox, for the orientation shown.
const corner = (sq: string, flipped: boolean) => {
  const f = FILES.indexOf(sq[0]), r = Number(sq[1]);
  return flipped ? { x: 7 - f, y: r - 1 } : { x: f, y: 8 - r };
};
const center = (sq: string, flipped: boolean) => { const c = corner(sq, flipped); return { x: c.x + 0.5, y: c.y + 0.5 }; };

function Arrow({ s, slot, dim, flipped }: { s: Suggestion; slot: number; dim: boolean; flipped: boolean }) {
  const a = center(s.from, flipped), b = center(s.to, flipped);
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
  const ux = dx / len, uy = dy / len;
  const head = 0.34;
  const x1 = a.x + ux * 0.25, y1 = a.y + uy * 0.25;
  const x2 = b.x - ux * (head * 0.9), y2 = b.y - uy * (head * 0.9);
  const tip = { x: b.x - ux * 0.08, y: b.y - uy * 0.08 };
  const px = -uy, py = ux;
  const pts = [
    `${tip.x},${tip.y}`,
    `${tip.x - ux * head + px * head * 0.55},${tip.y - uy * head + py * head * 0.55}`,
    `${tip.x - ux * head - px * head * 0.55},${tip.y - uy * head - py * head * 0.55}`,
  ].join(" ");
  const col = s.tier.color;
  const label = `${Math.round(s.pct)}%`;
  // Badge: top-left of the source square; several moves from one piece stack downward.
  const c0 = corner(s.from, flipped);
  const tl = { x: c0.x, y: c0.y + slot * 0.3 };
  return (
    <g data-rank={s.rank} data-tier={s.tier.id} className={`arrow${dim ? " dim" : ""}`}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={col} strokeWidth={0.14} strokeLinecap="round" />
      <polygon points={pts} fill={col} />
      <rect x={tl.x + 0.03} y={tl.y + 0.03} width={0.52} height={0.26} rx={0.08} fill={col} stroke="#fff" strokeWidth={0.025} />
      <text x={tl.x + 0.29} y={tl.y + 0.17} fill={s.tier.textColor} fontSize={0.19} fontWeight={700}
        textAnchor="middle" dominantBaseline="central" fontFamily="system-ui, sans-serif">{label}</text>
    </g>
  );
}

export function Board({ game, selected, targets, lastMove, moveKey, animate, onSquare, suggestions = [], activeRank, flipped = false }: Props) {
  const board = game.board();
  const turn = game.turn();
  const checkSq = game.inCheck()
    ? board.flat().find((p) => p && p.type === "k" && p.color === turn)?.square
    : undefined;

  return (
    <div className="board" role="grid" aria-label="Chess board" data-fen={game.fen()}>
      {(flipped ? [...board].reverse().map((row) => [...row].reverse()) : board).map((row, dr) =>
        row.map((piece, dc) => {
          // r/c are the real board indices (rank 8 = 0); dr/dc are positions on screen.
          const r = flipped ? 7 - dr : dr, c = flipped ? 7 - dc : dc;
          const sq = `${FILES[c]}${8 - r}` as Square;
          const isTarget = targets.includes(sq);
          const mine = !!piece && piece.color === turn;
          const cls = [
            "sq",
            (r + c) % 2 === 1 ? "dark" : "light",
            sq === selected && "sel",
            (sq === lastMove?.from || sq === lastMove?.to) && "last",
            sq === checkSq && "check",
            (mine || isTarget) && "live",
          ].filter(Boolean).join(" ");

          // Slide the piece that just moved from its previous square.
          const slide = animate && lastMove && sq === lastMove.to
            ? ({
                "--dx": (flipped ? -1 : 1) * (FILES.indexOf(lastMove.from[0]) - c),
                "--dy": (flipped ? -1 : 1) * (r - (8 - Number(lastMove.from[1]))),
              } as React.CSSProperties)
            : undefined;

          return (
            <div
              key={sq}
              role="button"
              tabIndex={0}
              aria-label={sq}
              className={cls}
              onClick={() => onSquare(sq)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSquare(sq))}
              onDragOver={(e) => isTarget && e.preventDefault()}
              onDrop={(e) => { if (isTarget) { e.preventDefault(); onSquare(sq); } }}
            >
              {dc === 0 && <span className="coord rank">{8 - r}</span>}
              {dr === 7 && <span className="coord file">{FILES[c]}</span>}
              {piece && (
                <span
                  key={slide ? `m${moveKey}` : "p"}
                  className={`pc ${piece.color}${slide ? " slide" : ""}`}
                  style={slide}
                  draggable={mine}
                  onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; if (sq !== selected) onSquare(sq); }}
                >
                  {GLYPH[piece.color + piece.type]}
                </span>
              )}
              {isTarget && <span className={piece ? "ring" : "dot"} />}
            </div>
          );
        }),
      )}
      {suggestions.length > 0 && (
        <svg className="arrows" viewBox="0 0 8 8" aria-label="Suggested moves">
          {suggestions.map((sg, i) => (
            <Arrow
              key={sg.rank}
              s={sg}
              flipped={flipped}
              slot={suggestions.slice(0, i).filter((o) => o.from === sg.from).length}
              dim={!!activeRank && activeRank !== sg.rank}
            />
          ))}
        </svg>
      )}
    </div>
  );
}

import type { Color, PieceSymbol } from "chess.js";
import { Piece } from "@/components/Piece";

interface Props {
  color: Color;
  name: string;
  /** Pieces of the opponent this player has captured. */
  captured: PieceSymbol[];
  /** Material points this player leads by (<= 0 shows nothing). */
  lead: number;
  active: boolean;
  /** Estimated accuracy 0..100 of this side's moves so far; null until one of them has been analysed. */
  accuracy: number | null;
}

/** Name strip above/below the board: avatar, captured pieces, material lead, accuracy, side to move. */
export function PlayerBar({ color, name, captured, lead, active, accuracy }: Props) {
  const opponent: Color = color === "w" ? "b" : "w";
  return (
    <div className={`player ${active ? "active" : ""}`}>
      <span className={`avatar ${color}`} aria-hidden>
        <Piece color={color} type="k" />
      </span>
      <div className="player-info">
        <strong>{name}</strong>
        <span className="captured" aria-label={`${captured.length} captured`}>
          {captured.map((t, i) => (
            <Piece key={i} color={opponent} type={t} className="mini" />
          ))}
          {lead > 0 && <b className="lead">+{lead}</b>}
        </span>
      </div>
      <span
        className="accuracy"
        title="Estimated accuracy: how little win chance this side's moves gave up, judged by the engine. An estimate, not chess.com's own number."
      >
        <small>Accuracy</small>
        <b>{accuracy === null ? "—" : `${accuracy.toFixed(1)}%`}</b>
      </span>
      {active && <span className="turn-pill">To move</span>}
    </div>
  );
}

import type { Color } from "chess.js";
import { Piece } from "@/components/Piece";

const CHOICES = ["q", "n", "r", "b"] as const;
export type PromotionChoice = (typeof CHOICES)[number];

interface Props {
  color: Color;
  /** Promotion square, e.g. "e8". */
  to: string;
  flipped: boolean;
  onPick: (piece: PromotionChoice) => void;
  onCancel: () => void;
}

/** chess.com-style picker: a column of pieces on the promotion file, queen on the edge square. */
export function PromotionPicker({ color, to, flipped, onPick, onCancel }: Props) {
  const file = "abcdefgh".indexOf(to[0]);
  const col = flipped ? 7 - file : file;
  const row = flipped ? Number(to[1]) - 1 : 8 - Number(to[1]); // 0 = top of the screen
  const fromTop = row === 0;

  return (
    <div className="promo" role="dialog" aria-label="Choose promotion piece" onClick={onCancel}>
      <div
        className={`promo-col ${fromTop ? "top" : "bottom"}`}
        style={{ left: `${col * 12.5}%` }}
        onClick={(e) => e.stopPropagation()}
      >
        {CHOICES.map((p) => (
          <button key={p} type="button" aria-label={`Promote to ${p.toUpperCase()}`} onClick={() => onPick(p)}>
            <Piece color={color} type={p} />
          </button>
        ))}
      </div>
    </div>
  );
}

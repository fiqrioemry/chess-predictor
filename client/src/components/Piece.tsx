import type { Color, PieceSymbol } from "chess.js";
import type { HTMLAttributes } from "react";

// Solid glyphs for both colours (the outline set looks thin); colour comes from CSS.
// U+FE0E forces text presentation so the pawn is not drawn as an emoji.
const GLYPH: Record<PieceSymbol, string> = {
  k: "♚",
  q: "♛",
  r: "♜",
  b: "♝",
  n: "♞",
  p: "♟\uFE0E",
};

interface Props extends HTMLAttributes<HTMLSpanElement> {
  color: Color;
  type: PieceSymbol;
  draggable?: boolean;
}

export function Piece({ color, type, className, ...rest }: Props) {
  return (
    <span className={`pc ${color}${className ? ` ${className}` : ""}`} {...rest}>
      {GLYPH[type]}
    </span>
  );
}

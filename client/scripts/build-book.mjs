// Builds src/engine/book.data.json, the opening book behind the "Book" suggestion.
//
// Source: lichess-org/chess-openings (CC0 / public domain), ~3,700 named lines in ECO order.
// Every line is replayed with chess.js; for each position on the way we record the move played and the
// name of the shortest (most general) opening that contains it. Positions are keyed by the first four
// FEN fields (board, side to move, castling, en passant) so transpositions share one entry.
//
// Needs network access, so it is NOT part of install/build; the generated file is committed.
//   bun run build-book
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Chess } from "chess.js";

const BASE = "https://raw.githubusercontent.com/lichess-org/chess-openings/master";
const OUT = fileURLToPath(new URL("../src/engine/book.data.json", import.meta.url));

const lines = [];
for (const f of ["a", "b", "c", "d", "e"]) {
  const res = await fetch(`${BASE}/${f}.tsv`);
  if (!res.ok) throw new Error(`${f}.tsv: HTTP ${res.status}`);
  for (const row of (await res.text()).split("\n").slice(1)) {
    const [, name, pgn] = row.split("\t");
    if (name && pgn) lines.push({ name, pgn });
  }
}

const key = (fen) => fen.split(" ").slice(0, 4).join(" ");
const names = [];
const nameIndex = new Map();
const idx = (n) => {
  if (!nameIndex.has(n)) { nameIndex.set(n, names.length); names.push(n); }
  return nameIndex.get(n);
};

// Shortest lines first, so a move is named after the most general opening that contains it.
const sans = (pgn) => pgn.replace(/\d+\.(\.\.)?/g, " ").split(/\s+/).filter(Boolean);
lines.sort((a, b) => sans(a.pgn).length - sans(b.pgn).length);

/** @type {Record<string, Record<string, number>>} */
const positions = {};
let moves = 0;
for (const { name, pgn } of lines) {
  const g = new Chess();
  for (const san of sans(pgn)) {
    const k = key(g.fen());
    const m = g.move(san);
    const entry = (positions[k] ??= {});
    const uci = m.from + m.to + (m.promotion ?? "");
    if (!(uci in entry)) { entry[uci] = idx(name); moves++; }
  }
}

writeFileSync(OUT, JSON.stringify({ names, positions }));
console.log(`${lines.length} lines -> ${Object.keys(positions).length} positions, ${moves} book moves, ${names.length} names -> ${OUT}`);

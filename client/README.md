# Chess Predictor

Browser chess board that predicts the outcome (White wins / Draw / Black wins) from a Stockfish evaluation.

| Part | Library | Role |
| --- | --- | --- |
| Rules, legal moves, FEN/PGN, draw/mate detection | [chess.js](https://github.com/jhlywa/chess.js) 1.4 | single source of truth for the position |
| Analysis | [Stockfish 19 WASM](https://www.npmjs.com/package/stockfish) (official engine, nmrugg/stockfish.js build) | runs in a Web Worker, spoken to over UCI |
| `src/engine/prediction.ts` | — | converts engine score / WDL to 3 probabilities |

Engine choice: `lite-single` (1.7 MB, no COOP/COEP headers needed). The full 94 MB build is stronger but
slow to load; swap the file names in `scripts/copy-engine.mjs` and `src/engine/stockfish.ts` to use it.

## Flow
chess.js move → `game.fen()` → `position fen …` / `go depth N movetime T` → `info … score … wdl …` →
`predict()` (flipped to White's perspective) → UI. A new position stops the running search and ignores its late output.

## Suggested moves
Stockfish runs with `MultiPV` = number of legal moves, so every move gets its own score. Each move's
expected score (win + draw/2, mover's view) is its chance of winning. The three best moves are offered as
Option 1–3 (highest chance first) and drawn as arrows; two promotions to one square count once. With fewer
than three legal moves you get fewer options.

An option's colour shows its own chance band:

| Band | Range | Colour |
| --- | --- | --- |
| Low | ≤30% | red |
| Medium | >30–65% | orange |
| High | >65–100% | green |

The low band has no floor, so a lost position still shows its best defences. Bands: `src/engine/suggestions.ts`.
More lines per search means a shallower depth in the same time, so the default time limit is 2.5 s.

## Board orientation
The **Flip** button puts Black at the bottom (and back). It only changes how the board is drawn: coordinates,
arrows and the move animation follow it, the position is untouched, and the choice survives *New game*.

## Commands (bun)
```
bun install        # also copies the engine into public/engine (postinstall)
bun run dev
bun run build
bun run verify     # headless check: UCI, chess.js, FEN→Stockfish, prediction, stop
```
License note: the Stockfish package is GPL-3.0.

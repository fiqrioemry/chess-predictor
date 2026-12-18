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
Stockfish runs with `MultiPV` = number of legal moves, so every move gets its own score. A move's win chance is
its expected score (win + draw/2, mover's view); its **loss** is how many points of win chance it gives up
compared with the best move. One move per class is offered and drawn as an arrow (two promotions to one square
count once):

| Class | Rule | Colour |
| --- | --- | --- |
| Best | the highest win chance | green |
| Excellent | best of the rest within 5 points of the best | light green |
| Blunder | best of the rest losing more than 20 points ("the tempting one") | red |
| Miss | loses 5–20 points, only when the best move offers at least 60% (a win was available to miss) | salmon |

A class with no matching move is shown as "None in this position", so you get 1–4 options; an equal position
usually has no Miss, and a lost one no Blunder. Classes and thresholds: `src/engine/suggestions.ts`.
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

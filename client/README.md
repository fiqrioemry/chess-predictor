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
compared with the best move overall. At most one move per class is offered and drawn as an arrow (two promotions
to one square count once):

| Class | Rule | Colour |
| --- | --- | --- |
| Book | the strongest move that is opening theory; shows the opening's name | brown |
| Great | the best move overall, if it is not theory and beats the runner-up by 10+ points (the critical / only good move) | blue |
| Excellent | best remaining move within 5 points of the best | light green |
| Miss | loses 5–20 points, only when the best move offers at least 60% (a win was available to miss) | salmon |

Theory moves are only ever offered as Book. A class with no matching move is not shown, so you get 0–4 rows: in
the start position every move is theory, so only the Book move appears; far out of book you usually get a single
Excellent (or Great) move. Blunders are never suggested. Classes and thresholds: `src/engine/suggestions.ts`.
More lines per search means a shallower depth in the same time, so the default time limit is 2.5 s.

### Opening book
`src/engine/book.data.json` holds ~3,900 named lines (5,579 positions, 8,192 moves) from
[lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0 / public domain). Positions are
keyed by board, side to move, castling and en passant, so transpositions match. The file is ~600 kB (100 kB gzipped)
and is loaded on demand as its own chunk. Regenerate it with `bun run build-book` (needs network).

## Board orientation
The **Flip** button puts Black at the bottom (and back). It only changes how the board is drawn: coordinates,
arrows and the move animation follow it, the position is untouched, and the choice survives *New game*.

## Commands (bun)
```
bun install        # also copies the engine into public/engine (postinstall)
bun run dev
bun run build
bun run verify     # headless check: UCI, chess.js, FEN→Stockfish, prediction, stop, book, suggestion classes
bun run build-book # regenerate the opening book (network)
```
License note: the Stockfish package is GPL-3.0.

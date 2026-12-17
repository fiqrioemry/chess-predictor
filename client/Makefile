ENV ?= development

# ─── Development ───────────────────────────────────────────
run:
	bun --env-file=.env.$(ENV) run dev

install:
	bun install

build:
	bun run build

preview:
	bun run preview

lint:
	bun run lint

# Headless engine check: UCI, chess.js, FEN -> Stockfish, prediction, stop
verify:
	bun run verify

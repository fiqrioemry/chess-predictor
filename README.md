# Chess Predictor

Browser chess board that predicts the outcome (White wins / Draw / Black wins) from a Stockfish evaluation, plus a small REST API for accounts.

| Folder | What | Stack | Details |
| --- | --- | --- | --- |
| [client/](client/) | Chess board and engine analysis (SPA) | React, Vite, chess.js, Stockfish WASM | [client/README.md](client/README.md), [client/CLAUDE.md](client/CLAUDE.md) |
| [server/](server/) | REST API: login, session refresh, profile | Bun, Hono, Prisma, PostgreSQL, Redis, Zod | [server/CLAUDE.md](server/CLAUDE.md) |

## Quick start

```bash
# server (needs Postgres + Redis; `make up` starts them with Docker)
cd server
make install
make up
make migrate name=init
make seed
make run            # http://localhost:5002/api/v1/health

# client
cd client
make install
make run            # http://localhost:5173
```

Open http://localhost:5173 and sign in at `/login`; the board is behind the login and needs the `prediction.use` permission (both roles have it).

Seeded accounts (password is `SEED_PASSWORD` in `server/.env.development`): `admin@chess-predictor.com` (ADMIN), `user@chess-predictor.com` (USER).

## API

```http
POST /api/v1/auth/login           { "email": "...", "password": "..." }
POST /api/v1/auth/refresh-token   (session cookie)
GET  /api/v1/auth/me              (session cookie) -> { user, permissions }
GET  /api/v1/health
```

The session lives in an httpOnly `sid-token` cookie, so the client must send requests with credentials.

## Make targets

Both folders have a `Makefile`; run `make` targets from inside the folder.

| client | server |
| --- | --- |
| `run`, `install`, `build`, `preview`, `lint`, `verify` | `run`, `install`, `test`, `generate`, `migrate name=…`, `seed`, `reset`, `up`, `down`, `prod-init`, `prod-update`, `prod-down` |

`make run` loads `.env.$(ENV)`, default `development` (`make run ENV=production` to switch).

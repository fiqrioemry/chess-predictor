# CLAUDE.md — Server Code Guidance

**Project:** Chess Predictor  
**Target:** Bun + Hono + Prisma + PostgreSQL backend  
**Audience:** Claude Code Agent / AI coding agent  
**Purpose:** This file is the coding guidance and implementation context for the backend/server project.

---

## 1. Read This First

This is the backend for Chess Predictor. The browser client (`../client`) does the chess work itself: rules through chess.js and analysis through Stockfish WASM in a Web Worker. The server is the source of truth for authentication, sessions and RBAC permissions, and is where anything that must persist or be trusted (accounts, saved games, history) belongs.

Current scope is deliberately small. The only implemented feature is auth:

```text
POST /api/v1/auth/login          = email + password, creates a session
POST /api/v1/auth/refresh-token  = renews the current session
GET  /api/v1/auth/me             = profile of the signed-in user + permissions
```

Do NOT add registration, logout, password reset, email verification, OAuth, 2FA, file storage or notifications unless explicitly requested. Add new domain features as new modules following section 3.

---

## 2. Backend Tech Stack

Use:

```text
Bun runtime
Hono
TypeScript
PostgreSQL
Prisma ORM (prisma-client-js, @prisma/adapter-pg)
Redis (Bun's built-in RedisClient)
Zod
hono/jwt for session tokens
Bun.password (argon2id) for password hashing
cuid for ids
dotenv (only for prisma.config.ts and the seed script)
```

Do NOT use Express. Do NOT add a library for something Bun or Hono already does.

---

## 3. Required Architecture

Feature/domain-oriented structure with clean separation:

```text
/src/
  index.ts                     Bun.serve + app wiring (cors, router, error handlers)

  config/
    env.ts                     the only place that reads process.env
    constant/
      auth.constant.ts         messages, error codes, rate limits
      user.constant.ts         activity-log action names
      permission.constant.ts   PERMISSIONS + ROLE_PERMISSIONS

  lib/
    database.ts                Prisma client (pg adapter)
    redis.ts                   Redis client

  middlewares/
    auth.middleware.ts         protect: cookie -> JWT -> session row -> c.set("user")
    permission.middleware.ts   requirePermission(key)
    limitter.middleware.ts     Redis rate limit
    cors.middleware.ts
    error.middleware.ts        errorHandler + notFoundHandler

  modules/
    auth/        auth.controller.ts, auth.service.ts, auth.schema.ts
    sessions/    sessions.repository.ts, sessions.service.ts, sessions.types.ts
    users/       user.repository.ts, user.types.ts

  routes/
    index.ts                   /api/v1/health + mounts v1
    v1/
      index.ts                 mounts every feature router
      auth.route.ts

  utils/
    cache.ts  client-ip.ts  generator.ts  hash.ts  jwt.ts  response.ts

/prisma/
  schema.prisma
  seed.ts                      idempotent: runs on every container start
  migrations/

/tests/
  integration/

.env.development   .env.production   (never committed with real values)
Makefile   Dockerfile   docker-compose.yml   docker-compose.dev.yml
```

A new feature `foo` adds `modules/foo/foo.{controller,service,repository,schema,types}.ts`, `routes/v1/foo.route.ts`, a line in `routes/v1/index.ts`, and `config/constant/foo.constant.ts`.

Import with the `@/` alias (`@/*` -> `src/*`). Prisma types and enums come from `generated/prisma`.

---

## 4. Prisma Schema Rules

Existing models:

```text
User             -> @@map("users")
Session          -> @@map("sessions")
UserActivityLog  -> @@map("user_activity_logs")
```

Existing enums:

```text
RoleEnum: USER, ADMIN
StatusEnum: ACTIVE, INACTIVE, BANNED
```

All new Prisma models MUST use:

```prisma
@@map("snake_case_table_name")
@map("snake_case_column_name") when DB column differs from field name
```

Use camelCase in TypeScript and Prisma field names, snake_case only in database aliases. Use `String @id @default(cuid())`. Keep enum values uppercase. Index foreign keys and common filters. Honour `deletedAt` (soft delete) in every read.

Migrations: `make migrate name=<what_changed>`. Never edit an applied migration. The generated client lives in `generated/prisma` (git-ignored); run `make generate` after pulling schema changes.

---

## 5. Auth Rules

There is NO public registration endpoint. Accounts are created by the seed script (`prisma/seed.ts`) or, later, by an ADMIN-only endpoint guarded by `user.create`.

Login rules, in order:

1. Unknown email, no password set or soft-deleted user -> `INVALID_CREDENTIALS` (same answer, do not reveal which emails exist).
2. `INACTIVE` status or no `verifiedAt` -> `EMAIL_NOT_VERIFIED`.
3. `BANNED` -> `ACCOUNT_BANNED` (403).
4. Wrong password -> `INVALID_CREDENTIALS`.
5. Success: in one transaction update `lastLogin`, insert the `sessions` row and write a `login` row to `user_activity_logs`. Then set the session cookie.

Session model:

```text
Cookie  sid-token   httpOnly, SameSite=Lax, Secure in production, maxAge = SESSION_EXPIRES_IN
JWT     { sub: userId, sid: sessionId, exp }  signed with SESSION_SECRET (HS256)
DB      sessions row is authoritative; deleting it revokes the session
```

`protect` verifies the JWT, loads the session + user, rejects expired, revoked, soft-deleted, banned and inactive users, and **slides the expiry**: a session that has run down for more than `SESSION_RENEW_INTERVAL` is renewed automatically. `POST /auth/refresh-token` forces a renewal and returns the new token and expiry.

Endpoints:

```http
POST   /api/v1/auth/login
POST   /api/v1/auth/refresh-token
GET    /api/v1/auth/me
GET    /api/v1/health
```

Never return `passwordHash`, session tokens' hashes or secrets in any response.

---

## 6. RBAC and Permission Rules

Backend is the source of truth for permissions. Role is only a high-level group; access control MUST use permission keys.

```ts
requirePermission(PERMISSIONS.PREDICTION_USE);
```

Every protected mutation endpoint MUST validate permission in the backend. Frontend button hiding is not security.

`GET /api/v1/auth/me` MUST return both user and permissions:

```json
{
  "success": true,
  "message": "Authenticated user retrieved successfully",
  "data": {
    "user": { "id": "...", "email": "...", "name": "...", "role": "USER", "status": "ACTIVE", "verifiedAt": "...", "lastLogin": "..." },
    "permissions": ["prediction.use"]
  }
}
```

The mapping is hardcoded in `src/config/constant/permission.constant.ts`:

```ts
export const ROLE_PERMISSIONS: Record<RoleEnum, Permission[] | ["*"]> = {
  USER: [PERMISSIONS.PREDICTION_USE],
  ADMIN: ["*"],
};
```

`["*"]` bypasses permission checks. When you add a role or a permission, update this file and the client's `permission.constant.ts` together.

---

## 7. Response Format

All API responses MUST be consistent (`src/utils/response.ts`).

Success:

```ts
type ResponseSuccess<T> = {
  success: true;
  message: string;
  data?: T;
  meta?: unknown;
  status: number;
};
```

Error:

```ts
type ResponseError = {
  success: false;
  message: string;
  status: number;
  code: string;
  errors?: Record<string, string>; // zod issues keyed by field path
};
```

Throw `HTTPException(status, { message, cause: <error code constant> })` for expected business errors; `errorHandler` turns it into a `ResponseError` with `code = cause`. Zod errors become `400 BAD_REQUEST` with a per-field `errors` map. Do not throw raw strings.

---

## 8. Validation Rules

Use Zod for body, query, params and any other external input. Schemas live in `feature.schema.ts`, and types are inferred from them (`z.infer`).

Controllers only:

1. Validate the request (`schema.parse(...)`).
2. Read the auth user from `c.get("user")`.
3. Call the service.
4. Return `responseOK` / `responseCreated`.

Controllers must not contain business logic.

---

## 9. Repository and Service Rules

Repository:

```text
Only database access (Prisma).
No business rules.
No HTTP response formatting.
Accepts an optional transaction client: tx ?? database.
```

Service:

```text
Business rules.
Transactions (db.$transaction).
Throws HTTPException for expected failures.
Returns plain data to the controller.
```

Controller:

```text
Hono context.
Request parsing.
Response formatting.
```

---

## 10. Environment Variables

Read env only in `src/config/env.ts`. Templates live in `.env.development` / `.env.production`:

```env
# db
REDIS_URL=redis://:password@localhost:6379
DATABASE_URL=postgres://user:password@localhost:5432/chess_predictor?sslmode=disable&schema=public

# server
PORT=5002
HOSTNAME=localhost
SERVER_URL=http://localhost:5002
CLIENT_URL=http://localhost:5173
CACHING_MAX_AGE=84600
SESSION_EXPIRES_IN=604800
SESSION_SECRET=<long random string>

# seed
SEED_PASSWORD=<initial password for seeded users>
```

`CLIENT_URL` is the single allowed CORS origin (credentials are on). Production additionally needs `APP_NAME`, `APP_PORT`, `APP_DOMAIN` for `docker-compose.yml`. Never commit real secrets; `SESSION_SECRET` falling back to its default is for local development only.

---

## 11. Commands

```bash
make install               # bun install
make up                    # Postgres + Redis for local dev (docker-compose.dev.yml)
make migrate name=init     # prisma migrate dev
make generate              # prisma generate
make seed                  # seed users (idempotent)
make run                   # bun --hot, loads .env.development (ENV=... to switch)
make test                  # bun test tests (needs Postgres + Redis)
make prod-init             # first deploy; make prod-update for later pushes
```

Seeded accounts (password from `SEED_PASSWORD`): `admin@chess-predictor.com` (ADMIN) and `user@chess-predictor.com` (USER).

---

## 12. Security Rules

1. Hash passwords with argon2id (`utils/hash.ts`).
2. Never return `passwordHash`, tokens or secrets beyond the documented login/refresh response.
3. Enforce permission in the backend, with `protect` before `requirePermission`.
4. Validate all input with Zod.
5. Rate-limit auth endpoints with `limitter(...)`. Note it keys on user id or the `guest_id` cookie, and lets a request through without counting when neither exists yet; it is abuse throttling, not a hard brute-force guarantee.
6. CORS allowlist is `CLIENT_URL` only.
7. Use soft delete (`deletedAt`) and filter it everywhere.
8. Never leak stack traces; unexpected errors return `INTERNAL_SERVER_ERROR`.
9. `getClientIp` is for display and audit, never for access control (headers can be forged).

---

## 13. Testing Guidance

Integration tests live in `tests/integration/` and run against the real Postgres and Redis from `.env.development`:

```bash
bun --env-file=.env.development test tests/integration/auth.test.ts
```

Each test file creates its own throwaway user (`test-<uuid>@example.test`) and deletes it in `afterAll` (sessions and logs cascade). Mount only the router under test on a fresh `Hono` app plus `errorHandler`, and call it with `app.request(...)`.

Cover at least: login success and failure cases, `/auth/me` returning permissions, `refresh-token` extending the session, and rejection of missing, revoked, banned and soft-deleted sessions.

---

## 14. Anti-Patterns to Avoid

Do NOT:

1. Expose public registration.
2. Trust frontend permissions.
3. Hardcode role checks inside controllers; use permission keys.
4. Put business logic in controllers or Prisma calls in services' callers.
5. Return `passwordHash` or tokens in user responses.
6. Skip `@@map` / `@map` on new Prisma schema.
7. Create endpoints without Zod validation.
8. Ignore `deletedAt` on reads.
9. Read `process.env` outside `config/env.ts`.
10. Make the seed script destructive; it runs on every container start.

---

## 15. Coding Agent Output Rules

When implementing:

1. Follow this CLAUDE.md and keep feature boundaries clean.
2. Prefer explicit permission checks.
3. Keep database operations in repositories.
4. Use transactions for multi-record updates.
5. Return the consistent response shape.
6. Keep code TypeScript-safe.
7. Do not invent new domain concepts unless necessary.
8. Update this file when you change the architecture, endpoints or env variables.
9. Add an entry to `CHANGELOG.md` in this folder for every change (format in its header: `Update ke-N`, the `git commit -m"..."` message, then bullets). Number entries in order.

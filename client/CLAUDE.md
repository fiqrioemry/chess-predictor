# CLAUDE.md — Frontend Code Guidance

**Project:** Chess Predictor  
**Target:** React + TypeScript SPA (Vite), later migratable to Next.js  
**Audience:** Claude Code Agent / AI coding agent  
**Purpose:** This file is the coding guidance and implementation context for the frontend project.

---

## 1. Read This First

You are working on a browser chess board that predicts the outcome of a position (White wins / Draw / Black wins) from a Stockfish evaluation. See `README.md` for the engine design; this file is about how to change the code.

Core domain separation:

```text
Rules / Position   = chess.js. The single source of truth for legal moves, FEN/PGN, check, mate and draw detection.
Analysis           = Stockfish WASM in a Web Worker, spoken to over UCI (src/engine/stockfish.ts).
Prediction         = engine score / WDL converted to 3 probabilities (src/engine/prediction.ts).
Suggestions        = up to 4 moves, one per class (Book / Great / Excellent / Miss); only classes that have a move are shown (src/engine/suggestions.ts, opening data in src/engine/book.ts).
Accuracy           = estimated per-side accuracy from the win-chance each move gave up (src/engine/accuracy.ts, fed by src/hooks/useAccuracy.ts).
Board UI           = rendering and input only (src/components/Board.tsx).
Server / Account   = auth and anything persisted. Lives in ../server, reached over the REST API.
```

Do NOT merge these concepts. The UI never decides legality (ask chess.js) and never computes probabilities (ask `predict()`).

---

## 2. Frontend Tech Stack

In use today:

```text
React 19
TypeScript
Vite
chess.js
stockfish (WASM, lite-single build, copied to public/engine by scripts/copy-engine.mjs)
React Router DOM
TanStack Query
Axios
Zustand
React Hook Form + Zod + @hookform/resolvers
plain CSS (src/index.css)
oxlint
bun (package manager and script runner)
```

Adopt these, with the conventions below, only when a feature needs them. Do not install them speculatively:

```text
Tailwind CSS + shadcn/ui
Lucide React icons
sonner
clsx + tailwind-merge
```

Styling is plain CSS with the variables at the top of `src/index.css`. Do not mix in a second styling system without being asked.

The look follows chess.com's dark theme: surfaces `--bg*`, green `--green` buttons with a bottom "lip" shadow, board squares `--light` / `--dark`. The board sits in a `container-type: inline-size` wrapper (`.board-wrap`), so board-internal sizes (pieces, coordinates, highlights) use `cqw` and scale with `--board`, which `.board-page` derives from the window height and width. Pieces are Unicode glyphs coloured in CSS (`Piece.tsx`); chess.com's own piece art is proprietary, so swap in an SVG set there if one is licensed.

Do NOT use Next.js in this frontend version. Keep the code modular so it can be migrated later.

---

## 3. Role and Permission Rule

The frontend MUST NOT rely on role checks for UI actions.

Role exists only as a high-level identity:

```ts
type RoleEnum = "USER" | "ADMIN";
```

Frontend access control MUST use permission keys returned by:

```http
GET /api/v1/auth/me
```

Expected response:

```ts
type MeResponse = {
  user: AuthUser; // id, email, name, role, status, verifiedAt, lastLogin
  permissions: string[]; // ["*"] means everything
};
```

Correct UI pattern:

```tsx
{
  can(PERMISSIONS.PREDICTION_USE) && <Button>Analyse position</Button>;
}
```

Avoid `if (user.role === "ADMIN")` for authorization. Role may be used for display labels and badges only.

Define keys once in `src/constants/permission.constant.ts` (mirror of the server's `permission.constant.ts`):

```ts
export const PERMISSIONS = {
  PREDICTION_USE: "prediction.use",
  USER_CREATE: "user.create",
  USER_READ: "user.read",
  USER_UPDATE: "user.update",
  USER_DELETE: "user.delete",
} as const;
```

---

## 4. Auth Store

Implemented in `/src/stores/auth.store.ts`. Required behavior:

```ts
type AuthState = {
  user: AuthUser | null;
  permissions: string[];
  isAuthenticated: boolean;
  isBootstrapped: boolean;
  setAuth: (payload: { user: AuthUser; permissions: string[] }) => void;
  clearAuth: () => void;
  can: (permission: string) => boolean;
  canAny: (permissions: string[]) => boolean;
  canAll: (permissions: string[]) => boolean;
};
```

`can(permission)` returns true when `permissions` includes `"*"` or the exact permission. Never duplicate `can()` logic inside components.

Flow:

```text
App start    useBootstrapAuth() -> GET /auth/me -> setAuth or clearAuth (both set isBootstrapped)
Login        useLogin() -> POST /auth/login -> GET /auth/me (login has no permissions) -> setAuth
Keep-alive   useSessionKeepAlive() in ProtectedRoute -> POST /auth/refresh-token every 30 min
Session lost any 401 outside the login request -> axios interceptor calls clearAuth() ->
             ProtectedRoute redirects to /login
```

Route guards: `ProtectedRoute` (signed in), `PublicRoute` (signed out only, returns to `location.state.from`), `PermissionRoute` (permission key, renders `ForbiddenPage`). Nest them in that order in `App.tsx`.

---

## 5. Folder Structure

```text
/public/
  engine/            copied from node_modules by scripts/copy-engine.mjs (git-ignored)

/scripts/
  copy-engine.mjs    runs on postinstall
  verify.mjs         headless check: UCI, chess.js, FEN -> Stockfish, prediction, stop, book, suggestion classes, accuracy
  build-book.mjs     regenerates src/engine/book.data.json (network; not part of install/build)

/src/
  assets/
  components/        Board.tsx and the other presentational pieces: Piece, PlayerBar (also shows the side's accuracy), EvalBar, MoveList,
                     PromotionPicker, GameOverDialog, Icon (inline SVG set), AppLayout (signed-in shell + side nav)
  constants/         auth.constant.ts, permission.constant.ts, route.constant.ts
  engine/            stockfish.ts, prediction.ts, suggestions.ts, accuracy.ts, book.ts + book.data.json (no React imports)
  features/
    auth/
      auth.api.ts      raw axios calls: login, refreshToken, getMe
      auth.query.ts    useBootstrapAuth, useLogin, useRefreshSession
      auth.types.ts
  hooks/             useSessionKeepAlive.ts, useAccuracy.ts (remembers each position's eval, scores the moves)
  lib/               axios.ts (ApiError, interceptors), query.ts (QueryClient)
  pages/             LoginPage.tsx, BoardPage.tsx, ForbiddenPage.tsx
  routes/            ProtectedRoute.tsx, PublicRoute.tsx, PermissionRoute.tsx
  schemas/           auth.schema.ts (zod)
  stores/            auth.store.ts
  types/             response.type.ts
  utils/             material.ts (captured pieces / material lead for the player bars, display only)
  App.tsx            providers + route table
  main.tsx
  index.css
```

Use the `@/` alias (`@/*` -> `src/*`) for imports across folders.

Add these only when the feature that needs them lands:

```text
/src/
  features/<name>/   one folder per feature, same three files as auth
  hooks/             usePermission.ts, useDebounce.ts ...
  pages/             NotFoundPage.tsx (today unknown paths redirect to /)
  stores/            ui.store.ts
```

Keep `src/engine/` free of React and DOM-UI code: `scripts/verify.mjs` exercises it headless.

---

## 6. API Layer Rules

Every feature has:

```text
feature.api.ts    = raw axios calls only
feature.query.ts  = TanStack Query hooks only
feature.types.ts  = feature response/request types if needed
```

API functions MUST NOT call React hooks. Query hooks MUST NOT contain UI logic.

Example:

```ts
// auth.api.ts
export async function getMe() {
  const res = await api.get<ResponseSuccess<MeResponse>>("/auth/me");
  return res.data.data;
}
```

```ts
// auth.query.ts
export const authKeys = { me: ["auth", "me"] as const };
export function useBootstrapAuth() {
  const query = useQuery({ queryKey: authKeys.me, queryFn: getMe, retry: false });
  // ...sync into the auth store
}
```

Paths are relative to `VITE_API_URL`, which already ends in `/api/v1`.

---

## 7. Axios Rules

`/src/lib/axios.ts` does the following; keep it that way:

1. `baseURL` from `import.meta.env.VITE_API_URL`.
2. `withCredentials: true`. The server authenticates with an httpOnly `sid-token` cookie, so there is no token to store in JS and none to put in an `Authorization` header.
3. Every failure is rejected as an `ApiError` (`message`, `status`, `code`, `errors`); `status` 0 / `NETWORK_ERROR` means the server was unreachable.
4. On `401`, clear auth and redirect to login (except for the login request itself).
5. Backend validation errors are not swallowed; map `errors[field]` onto form fields.

Response shapes (see the server CLAUDE.md, section 7):

```ts
type ResponseSuccess<T> = { success: true; message: string; data: T; meta?: unknown; status: number };

type ResponseError = {
  success: false;
  message: string;
  status: number;
  code: string;
  errors?: Record<string, string>;
};
```

Session refresh: the server slides the session expiry on normal requests; call `POST /auth/refresh-token` only to force a renewal.

---

## 8. Environment

Vite exposes only `VITE_*` variables, and they end up in the public bundle. Never put secrets in them.

```env
VITE_API_URL=http://localhost:5002/api/v1
```

`.env.development` is loaded by `make run`; `.env` holds the production value. Both are git-ignored. The server's `CLIENT_URL` must equal the origin the client is served from, because CORS allows exactly one origin with credentials.

---

## 9. Forms and Validation Rules

Use React Hook Form + Zod (`zodResolver`) for all forms; `LoginPage.tsx` is the reference implementation.

1. Every form has a Zod schema in `/src/schemas`.
2. Infer TypeScript types from Zod.
3. Show backend validation errors next to fields.
4. Do not submit empty strings for optional numeric/date fields; convert to `undefined` or `null` per the API contract.

---

## 10. Chess and Engine Rules

1. Every position change goes through chess.js; derive the FEN with `game.fen()` and pass that to the engine.
2. A new position stops the running search and ignores its late output (stale `info` lines must not update the UI).
3. The engine speaks from the side to move; `predict()` flips to White's perspective. Do not flip again in the UI.
4. Clean up the Web Worker on unmount.
5. Keep the `lite-single` build unless asked otherwise: the full build is ~94 MB and needs COOP/COEP headers. If the engine files change, update both `scripts/copy-engine.mjs` and `src/engine/stockfish.ts`.
6. Suggestions are at most one move per class, in `MOVE_CLASSES` order: Book (the strongest move that is opening theory, with its opening name; theory moves are only ever offered as Book), Great (the best move overall when it is not theory and beats the runner-up by ≥ `GREAT_MIN_GAP` = 10), Excellent (best remaining move within `EXCELLENT_MAX_LOSS` = 5 of the best) and Miss (only when the best move offers ≥ `MISS_MIN_BEST` = 60%; loses more than 5 and at most `MISS_MAX_LOSS` = 20). Loss is in win-chance points (expected score, win + draw/2) versus the best move overall. A class with no matching move is absent and its row is not rendered, so when only theory exists the panel shows just the Book move. Blunders are never suggested. Classes, colours, symbols and thresholds are defined once in `src/engine/suggestions.ts`; the UI reads `MOVE_CLASSES` and does not redefine thresholds, re-rank, or show percentages.

The opening book is `src/engine/book.data.json` (generated by `bun run build-book` from lichess-org/chess-openings, CC0; needs network, so the file is committed). It is ~600 kB, so `loadBook()` fetches it on demand as its own chunk; until it arrives, or if it fails, there are simply no Book moves. Positions are keyed by the first four FEN fields, so transpositions match.
7. Accuracy is shown per side in `PlayerBar` and is an estimate (chess.com's formula is not public; this is the Lichess curve on our win chances). A move is scored from White's win chance (`(white + draw/2) * 100` from `predict()`) in the position before and after it, flipped for Black; `gameAccuracy()` in `src/engine/accuracy.ts` does the maths and the UI never recomputes it. Only steady evals are recorded (depth ≥ `MIN_SUGGESTION_DEPTH` or search done, or the game is over), keyed by `positionKey()` (first four FEN fields); a move missing either eval is skipped, and a side with no scored move shows "—".
8. Board orientation (`flipped`) is display-only state in the page and a prop of `Board`. Never touch the chess.js position, the FEN or the engine for it; any new overlay must map squares through the board's orientation (see `corner()` in `Board.tsx`).
9. Run `make verify` after touching anything under `src/engine/` or `scripts/`.

---

## 11. Naming Convention

```text
PascalCase for components and pages.
camelCase for variables and functions.
kebab-case for route paths.
SCREAMING_SNAKE_CASE for permission constant keys.
```

Examples:

```text
BoardPage.tsx
useAnalysis()
PERMISSIONS.PREDICTION_USE
/api/v1/auth/refresh-token
```

---

## 12. Component Rules

Components should be small and composable. Page files compose feature components and query hooks only; avoid giant files containing all logic. `App.tsx` currently holds the game state and the analysis wiring; when it grows, extract hooks (for example `useGame`, `useAnalysis`) before adding more state to it.

---

## 13. State Management Rules

Use TanStack Query for server state. Use Zustand only for client state: auth state, theme, UI toggles. Game state stays local to the board page (chess.js instance plus React state) and is not mirrored into a global store.

---

## 14. Error, Empty, and Loading States

Every data view handles: loading, error, empty, success, forbidden. Engine states count too: engine loading, engine failed to start (show a message, keep the board usable) and analysis in progress.

---

## 15. Commands

```bash
make install     # bun install (also copies the engine into public/engine)
make run         # vite dev server, loads .env.development
make build       # tsc -b && vite build
make lint        # oxlint
make verify      # headless engine check
bun run build-book   # regenerate the opening book (network)
```

---

## 16. Anti-Patterns to Avoid

Do NOT:

1. Hardcode role checks for buttons.
2. Put API calls directly inside components.
3. Re-implement chess rules, move legality or draw detection outside chess.js.
4. Store server data in Zustand unnecessarily.
5. Create one giant `types.ts` for all features.
6. Create forms without Zod schemas.
7. Ignore backend permission errors.
8. Use `any` unless unavoidable and documented.
9. Rename backend response fields without a mapping layer.
10. Put secrets in `VITE_*` variables.
11. Import React or DOM code into `src/engine/`.

---

## 17. Coding Agent Output Rules

When implementing:

1. Follow the folder structure unless there is a strong reason.
2. Keep files focused and readable.
3. Prefer complete working features over placeholder UI.
4. Add TODO comments only for intentionally deferred integration.
5. Keep names aligned with the backend API contract.
6. Ensure `make build` passes (TypeScript) and `make lint` has no new warnings.
7. Use permission keys consistently.
8. Create reusable components when patterns repeat.
9. Update this file when you change the stack, structure or env variables.
10. Add an entry to `CHANGELOG.md` in this folder for every change (format in its header: `Update ke-N`, the `git commit -m"..."` message, then bullets). Number entries in order.

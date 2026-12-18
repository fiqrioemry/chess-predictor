// End-to-end check of the integration: chess.js <-> FEN <-> Stockfish (UCI) <-> prediction.
// Uses the same engine build the browser loads (lite single-threaded WASM).
import { createRequire } from "node:module";
import { Chess } from "chess.js";
import { parseInfo, predict } from "../src/engine/prediction.ts";
import { BLUNDER_MIN_LOSS, EXCELLENT_MAX_LOSS, MISS_MIN_BEST, MOVE_CLASSES, pickSuggestions } from "../src/engine/suggestions.ts";

const require = createRequire(import.meta.url);
let failures = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!ok) failures++;
};

const listeners = new Set();
const engine = require("stockfish")("lite-single", (line) => listeners.forEach((l) => l(line)));
const send = (c) => engine.processCommand(c);
const waitFor = (pred, ms = 30000) =>
  new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("timeout")), ms);
    const fn = (l) => { if (pred(l)) { clearTimeout(t); listeners.delete(fn); res(l); } };
    listeners.add(fn);
  });

async function search(fen, go = "depth 12") {
  let last = null;
  const fn = (l) => { const i = parseInfo(l); if (i && (i.multipv ?? 1) === 1) last = i; };
  listeners.add(fn);
  const done = waitFor((l) => l.startsWith("bestmove"));
  send(`position fen ${fen}`);
  send(`go ${go}`);
  const bm = (await done).split(" ")[1];
  listeners.delete(fn);
  return { info: last, bestmove: bm };
}

// 1. UCI handshake
let p = waitFor((l) => l === "uciok"); send("uci");
check("UCI handshake (uciok)", !!(await p));
send("setoption name UCI_ShowWDL value true");
p = waitFor((l) => l === "readyok"); send("isready");
check("isready -> readyok", !!(await p));

// 2. chess.js validates moves, rejects illegal ones
const g = new Chess();
let illegal = false;
try { g.move("e5"); } catch { illegal = true; }
check("chess.js rejects illegal move", illegal);
g.move("e4");
check("chess.js accepts legal move, FEN updates", g.fen().startsWith("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq"), g.fen());

// 3. FEN from chess.js analysed by Stockfish; bestmove legal in chess.js
const r = await search(g.fen());
const legal = g.moves({ verbose: true }).some((m) => m.lan === r.bestmove);
check("Stockfish analyses chess.js FEN", !!r.info, `depth ${r.info?.depth}, bestmove ${r.bestmove}`);
check("Stockfish bestmove is legal per chess.js (no state conflict)", legal);
check("WDL reported", !!r.info?.wdl, JSON.stringify(r.info?.wdl));

// 4. Prediction from engine output (black to move -> converted to White's perspective)
const pr = predict(r.info.score, g.turn(), r.info.wdl);
const sum = pr.white + pr.draw + pr.black;
check("Prediction probabilities sum to 1", Math.abs(sum - 1) < 1e-9, `W ${pr.white.toFixed(3)} D ${pr.draw.toFixed(3)} B ${pr.black.toFixed(3)}`);
check("Start-ish position is not decisive", pr.draw > 0.3 && Math.abs(pr.white - pr.black) < 0.3);

// 5. Decisive position: White (to move) is up a queen -> White should be predicted to win
const up = new Chess("4k3/8/8/8/8/8/8/Q3K3 w - - 0 1");
const r2 = await search(up.fen());
const p2 = predict(r2.info.score, up.turn(), r2.info.wdl);
check("White up a queen -> predicts White", p2.label === "White" && p2.white > 0.9, `W ${p2.white.toFixed(3)}`);
// Same position, black to move: perspective flip must still favour White
const upB = new Chess("4k3/8/8/8/8/8/8/Q3K3 b - - 0 1");
const r3 = await search(upB.fen());
const p3 = predict(r3.info.score, upB.turn(), r3.info.wdl);
check("Perspective flip (black to move) still favours White", p3.label === "White" && p3.whiteCp > 0, `whiteCp ${p3.whiteCp}`);

// 6. Mate: scholar's mate in one
const m = new Chess("r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4");
const r4 = await search(m.fen(), "depth 8");
check("Finds Qxf7# and score is mate", r4.bestmove === "h5f7" && r4.info.score.kind === "mate", `${r4.bestmove} ${JSON.stringify(r4.info.score)}`);
m.move({ from: "h5", to: "f7" });
check("chess.js confirms checkmate", m.isCheckmate());

// 7. Stop / update on position change: interrupt a long search, then search a new position
const long = waitFor((l) => l.startsWith("bestmove"));
send(`position fen ${new Chess().fen()}`);
send("go infinite");
await new Promise((r) => setTimeout(r, 300));
const t0 = Date.now();
send("stop");
await long;
check("Search can be stopped", Date.now() - t0 < 2000, `${Date.now() - t0}ms`);
const r5 = await search(up.fen(), "depth 6");
check("Engine usable after stop", !!r5.info);

// 8. Draw detection by chess.js
check("chess.js detects insufficient material draw", new Chess("8/8/8/4k3/8/8/8/4K3 w - - 0 1").isDraw());

// 9. MultiPV: one line per legal move, all legal per chess.js, each suggestion is rated by its loss vs the best
{
  const pos = new Chess("r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P1B2/2P1PN2/PP1NBPPP/R2Q1RK1 w - - 0 9");
  const n = pos.moves().length;
  const lines = new Map();
  const fn = (l) => { const i = parseInfo(l); if (i) lines.set(i.multipv ?? 1, { multipv: i.multipv ?? 1, depth: i.depth, score: i.score, wdl: i.wdl, pv: i.pv ?? [] }); };
  listeners.add(fn);
  send(`setoption name MultiPV value ${n}`);
  p = waitFor((l) => l === "readyok"); send("isready"); await p;
  const done = waitFor((l) => l.startsWith("bestmove"));
  send(`position fen ${pos.fen()}`); send("go depth 8 movetime 3000"); await done;
  listeners.delete(fn);
  send("setoption name MultiPV value 1");
  const arr = [...lines.values()];
  check("MultiPV returns one line per legal move", arr.length === n, `${arr.length}/${n}`);
  const legalLan = new Set(pos.moves({ verbose: true }).map((m) => m.lan));
  check("every MultiPV first move is legal per chess.js", arr.every((l) => legalLan.has(l.pv[0])));
  const picks = pickSuggestions(arr);
  const order = MOVE_CLASSES.map((c) => c.id);
  const ids = picks.map((s) => s.kind.id);
  const inOrder = ids.every((id, i) => i === 0 || order.indexOf(ids[i - 1]) < order.indexOf(id)) && new Set(ids).size === ids.length;
  const bestPct = picks[0]?.pct ?? 0;
  const rated = picks.every((s) => {
    const loss = bestPct - s.pct;
    if (Math.abs(loss - s.loss) > 1e-9) return false;
    if (s.kind.id === "best") return loss === 0;
    if (s.kind.id === "excellent") return loss <= EXCELLENT_MAX_LOSS;
    if (s.kind.id === "miss") return bestPct >= MISS_MIN_BEST && loss > EXCELLENT_MAX_LOSS && loss <= BLUNDER_MIN_LOSS;
    return loss > BLUNDER_MIN_LOSS;
  });
  check("best is always offered and first; classes unique and in display order, rated by loss vs best",
    picks[0]?.kind.id === "best" && inOrder && rated && picks.length <= 4,
    picks.map((s) => `${s.kind.id} ${s.from}${s.to} -${s.loss.toFixed(0)}`).join(" | "));
  const legal2 = picks.every((s) => legalLan.has(s.from + s.to + (s.promotion ?? "")));
  check("every option is a legal move", legal2);
}

// 10. Classification (synthetic lines; wdl with no draws => expected score == win share)
{
  const mk = (pct, mv) => ({ multipv: 1, depth: 1, score: { kind: "cp", value: 0 }, wdl: { win: pct * 10, draw: 0, loss: 1000 - pct * 10 }, pv: [mv] });
  const t = (pcts) => pickSuggestions(pcts.map(([p, m]) => mk(p, m))).map((s) => `${s.kind.id}:${s.from}${s.to}`).join(",");
  check("winning position offers all four, in order best, excellent, blunder, miss",
    t([[90, "a2a3"], [88, "b2b3"], [75, "c2c3"], [30, "d2d3"], [10, "e2e3"]]) === "best:a2a3,excellent:b2b3,blunder:d2d3,miss:c2c3");
  check("equal position has no miss (nothing winning to miss); mid-loss moves get no class",
    t([[52, "a2a3"], [51, "b2b3"], [45, "c2c3"], [20, "d2d3"]]) === "best:a2a3,excellent:b2b3,blunder:d2d3");
  check("a lost position still offers best and excellent, never a blunder",
    t([[3, "a2a3"], [1, "b2b3"], [2, "c2c3"], [0.5, "d2d3"]]) === "best:a2a3,excellent:c2c3");
  check("a single legal move is just best", t([[50, "a2a3"]]) === "best:a2a3");
  check("two equal moves: second is excellent", t([[50, "a2a3"], [50, "b2b3"]]) === "best:a2a3,excellent:b2b3");
  check("excellent boundary: loss 5 is excellent, 5.1 is not", t([[60, "a2a3"], [55, "b2b3"]]) === "best:a2a3,excellent:b2b3" && t([[60, "a2a3"], [54.9, "b2b3"]]) === "best:a2a3,miss:b2b3");
  check("miss/blunder boundary: loss 20 is a miss, 20.1 a blunder", t([[80, "a2a3"], [60, "b2b3"]]) === "best:a2a3,miss:b2b3" && t([[80, "a2a3"], [59.9, "b2b3"]]) === "best:a2a3,blunder:b2b3");
  check("miss needs a winning best move (59.9 no, 60 yes)", t([[59.9, "a2a3"], [50, "b2b3"]]) === "best:a2a3" && t([[60, "a2a3"], [50, "b2b3"]]) === "best:a2a3,miss:b2b3");
  check("promotions to one square count once, best piece kept", t([[90, "e7e8q"], [40, "e7e8n"], [30, "e7e8r"], [20, "a2a3"]]) === "best:e7e8,blunder:a2a3");
  check("no lines gives no suggestions", pickSuggestions([]).length === 0);
  check("mate for mover is best", pickSuggestions([{ multipv: 1, depth: 1, score: { kind: "mate", value: 1 }, pv: ["h5f7"] }])[0]?.kind.id === "best");
}

engine.terminate?.();
console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll checks passed");
process.exit(failures ? 1 : 0);

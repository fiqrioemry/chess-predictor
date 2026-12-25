// End-to-end check of the integration: chess.js <-> FEN <-> Stockfish (UCI) <-> prediction.
// Uses the same engine build the browser loads (lite single-threaded WASM).
import { createRequire } from "node:module";
import { Chess } from "chess.js";
import { parseInfo, predict } from "../src/engine/prediction.ts";
import { readFileSync } from "node:fs";
import { createBook } from "../src/engine/book.ts";
import { gameAccuracy, moveAccuracy, positionKey } from "../src/engine/accuracy.ts";
import { EXCELLENT_MAX_LOSS, GREAT_MIN_GAP, MISS_MAX_LOSS, MISS_MIN_BEST, MOVE_CLASSES, pickSuggestions } from "../src/engine/suggestions.ts";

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

// 9. MultiPV + opening book on real engine output
const book = createBook(JSON.parse(readFileSync(new URL("../src/engine/book.data.json", import.meta.url), "utf8")));
async function multipv(pos, go) {
  const n = pos.moves().length;
  const lines = new Map();
  const fn = (l) => { const i = parseInfo(l); if (i) lines.set(i.multipv ?? 1, { multipv: i.multipv ?? 1, depth: i.depth, score: i.score, wdl: i.wdl, pv: i.pv ?? [] }); };
  listeners.add(fn);
  send(`setoption name MultiPV value ${n}`);
  p = waitFor((l) => l === "readyok"); send("isready"); await p;
  const done = waitFor((l) => l.startsWith("bestmove"));
  send(`position fen ${pos.fen()}`); send(`go ${go}`); await done;
  listeners.delete(fn);
  send("setoption name MultiPV value 1");
  return [...lines.values()];
}
const order = MOVE_CLASSES.map((c) => c.id);
function rulesHold(picks, bookMoves) {
  const ids = picks.map((s) => s.kind.id);
  const inOrder = ids.every((id, i) => i === 0 || order.indexOf(ids[i - 1]) < order.indexOf(id)) && new Set(ids).size === ids.length;
  const top = Math.max(...picks.map((s) => s.pct - s.loss)); // loss is measured against the best move overall
  return inOrder && picks.every((s) => {
    if (Math.abs(top - s.pct - s.loss) > 1e-9) return false;
    const isBook = bookMoves.has(s.from + s.to);
    if (s.kind.id === "book") return isBook && !!s.opening;
    if (isBook) return false; // theory moves are only ever offered as Book
    if (s.kind.id === "excellent") return s.loss <= EXCELLENT_MAX_LOSS;
    if (s.kind.id === "miss") return top >= MISS_MIN_BEST && s.loss > EXCELLENT_MAX_LOSS && s.loss <= MISS_MAX_LOSS;
    return s.kind.id === "great" && s.loss === 0;
  });
}
{
  const start = new Chess();
  const startBook = book.movesFor(start.fen());
  check("book knows the 20 first moves of the start position, named", startBook.size === 20 && startBook.get("e2e4") === "King's Pawn Game", `${startBook.size} moves, e4 = ${startBook.get("e2e4")}`);
  const afterE4E5 = new Chess(); afterE4E5.move("e4"); afterE4E5.move("e5"); afterE4E5.move("Nf3");
  check("book follows a line (1.e4 e5 2.Nf3 -> Nc6 is theory)", book.movesFor(afterE4E5.fen()).has("b8c6"));
  const viaTransposition = new Chess(); for (const m of ["d4", "Nf6", "c4", "e6", "Nc3", "Bb4"]) viaTransposition.move(m);
  const other = new Chess(); for (const m of ["c4", "e6", "d4", "Nf6", "Nc3", "Bb4"]) other.move(m);
  check("transpositions reach the same book entry", viaTransposition.fen().split(" ").slice(0, 4).join(" ") === other.fen().split(" ").slice(0, 4).join(" ") && book.movesFor(viaTransposition.fen()).size === book.movesFor(other.fen()).size && book.movesFor(other.fen()).size > 0);
  const deep = new Chess("r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P1B2/2P1PN2/PP1NBPPP/R2Q1RK1 w - - 0 9");
  check("a middlegame position is out of book", book.movesFor(deep.fen()).size === 0);

  const lines = await multipv(start, "depth 8 movetime 3000");
  check("MultiPV returns one line per legal move", lines.length === start.moves().length, `${lines.length}/${start.moves().length}`);
  const legalLan = new Set(start.moves({ verbose: true }).map((m) => m.lan));
  check("every MultiPV first move is legal per chess.js", lines.every((l) => legalLan.has(l.pv[0])));
  const picks = pickSuggestions(lines, startBook);
  check("start position: a Book move is offered, first, with its opening; the rules hold", picks[0]?.kind.id === "book" && rulesHold(picks, startBook) && picks.every((s) => legalLan.has(s.from + s.to + (s.promotion ?? ""))),
    picks.map((s) => `${s.kind.id} ${s.from}${s.to}${s.opening ? ` (${s.opening})` : ` -${s.loss.toFixed(0)}`}`).join(" | "));

  const mid = await multipv(deep, "depth 8 movetime 3000");
  const midPicks = pickSuggestions(mid, book.movesFor(deep.fen()));
  check("out of book: no Book move, at least one class, the rules hold", midPicks.length >= 1 && midPicks.every((s) => s.kind.id !== "book") && rulesHold(midPicks, new Map()),
    midPicks.map((s) => `${s.kind.id} ${s.from}${s.to} -${s.loss.toFixed(0)}`).join(" | "));
}

// 10. Classification (synthetic lines; wdl with no draws => expected score == win share)
{
  const mk = (pct, mv) => ({ multipv: 1, depth: 1, score: { kind: "cp", value: 0 }, wdl: { win: pct * 10, draw: 0, loss: 1000 - pct * 10 }, pv: [mv] });
  const t = (pcts, theory = {}) => pickSuggestions(pcts.map(([p, m]) => mk(p, m)), new Map(Object.entries(theory))).map((s) => `${s.kind.id}:${s.from}${s.to}`).join(",");
  check("quiet winning position: top move is excellent, a weaker one is a miss", t([[90, "a2a3"], [88, "b2b3"], [75, "c2c3"], [30, "d2d3"]]) === "excellent:a2a3,miss:c2c3");
  check("a move that beats every alternative by 10+ is great (and the next is a miss)", t([[90, "a2a3"], [70, "b2b3"], [60, "c2c3"]]) === "great:a2a3,miss:b2b3");
  check("great boundary: gap 10 is great, 9.9 is excellent", t([[80, "a2a3"], [70, "b2b3"]]) === "great:a2a3,miss:b2b3" && t([[80, "a2a3"], [70.1, "b2b3"]]) === "excellent:a2a3,miss:b2b3");
  check("excellent boundary: loss 5 is excellent only (no miss), 5.1 is a miss", t([[60, "a2a3"], [55, "b2b3"]]) === "excellent:a2a3" && t([[60, "a2a3"], [54.9, "b2b3"]]) === "excellent:a2a3,miss:b2b3");
  check("miss boundary: loss 20 is a miss, 20.1 is not offered", t([[80, "a2a3"], [60, "b2b3"]]) === "great:a2a3,miss:b2b3" && t([[80, "a2a3"], [59.9, "b2b3"]]) === "great:a2a3");
  check("miss needs a winning best move (59.9 no, 60 yes)", t([[59.9, "a2a3"], [50, "b2b3"]]) === "excellent:a2a3" && t([[60, "a2a3"], [50, "b2b3"]]) === "great:a2a3,miss:b2b3");
  check("lost position: just the best defence, as excellent", t([[3, "a2a3"], [1, "b2b3"], [2, "c2c3"], [0.5, "d2d3"]]) === "excellent:a2a3");
  check("a forced (single) move is not great", t([[50, "a2a3"]]) === "excellent:a2a3");
  check("no blunders are ever suggested", !pickSuggestions([mk(90, "a2a3"), mk(5, "b2b3")]).some((s) => s.loss > MISS_MAX_LOSS));
  // book
  check("only theory available -> only the Book move", t([[50, "a2a3"], [20, "b2b3"]], { a2a3: "Opening X" }) === "book:a2a3");
  check("book move plus a near-best non-book move", t([[55, "a2a3"], [52, "b2b3"]], { b2b3: "Opening Y" }) === "book:b2b3,excellent:a2a3");
  check("theory moves are never reused as excellent / great / miss", t([[60, "a2a3"], [59, "b2b3"], [58, "c2c3"]], { a2a3: "X", b2b3: "Y" }) === "book:a2a3,excellent:c2c3");
  check("book move that is far from best does not hide a great move", t([[90, "a2a3"], [40, "b2b3"]], { b2b3: "Y" }) === "book:b2b3,great:a2a3");
  check("with several theory moves the strongest is offered, with its opening", (() => {
    const r = pickSuggestions([mk(50, "a2a3"), mk(52, "b2b3"), mk(51, "c2c3")], new Map([["a2a3", "A"], ["c2c3", "C"]]));
    return r[0].kind.id === "book" && r[0].from + r[0].to === "c2c3" && r[0].opening === "C" && r[1]?.from + r[1]?.to === "b2b3";
  })());
  check("promotions to one square count once, best piece kept", t([[90, "e7e8q"], [40, "e7e8n"], [30, "e7e8r"], [20, "a2a3"]]) === "great:e7e8");
  check("no lines gives no suggestions", pickSuggestions([]).length === 0);
  check("mate for mover is great against weaker moves", pickSuggestions([{ multipv: 1, depth: 1, score: { kind: "mate", value: 1 }, pv: ["h5f7"] }, mk(10, "a2a3")])[0]?.kind.id === "great");
  check("GREAT_MIN_GAP / EXCELLENT_MAX_LOSS / MISS_* constants are as documented", GREAT_MIN_GAP === 10 && EXCELLENT_MAX_LOSS === 5 && MISS_MIN_BEST === 60 && MISS_MAX_LOSS === 20);
}

// 11. Accuracy (synthetic win chances, White's perspective, then a real game: fool's mate)
{
  const mv = (color, before, after) => ({ color, before, after });
  const near = (a, b, eps = 1e-6) => a !== null && Math.abs(a - b) < eps;
  check("move accuracy: no loss is 100, a gain is 100, more loss means less accuracy",
    moveAccuracy(0) === 100 && moveAccuracy(-30) === 100 && moveAccuracy(5) > moveAccuracy(10) && moveAccuracy(10) > moveAccuracy(40) && moveAccuracy(100) >= 0 && moveAccuracy(100) < 5,
    `0:${moveAccuracy(0)} 5:${moveAccuracy(5).toFixed(1)} 10:${moveAccuracy(10).toFixed(1)} 40:${moveAccuracy(40).toFixed(1)}`);
  check("no moves, or no evals yet: accuracy is null for both sides", gameAccuracy([]).w === null && gameAccuracy([mv("w", undefined, 50)]).w === null);
  const perfect = gameAccuracy([mv("w", 50, 50), mv("b", 50, 50), mv("w", 50, 52), mv("b", 52, 52)]);
  check("moves that lose nothing give 100% to both sides", near(perfect.w, 100) && near(perfect.b, 100), `${perfect.w} / ${perfect.b}`);
  // White blunders (50 -> 10, Black's reply keeps the 10); Black plays on perfectly.
  const whiteBlunder = gameAccuracy([mv("w", 50, 10), mv("b", 10, 10)]);
  check("a White blunder lowers White only", whiteBlunder.w < 30 && near(whiteBlunder.b, 100), `${whiteBlunder.w?.toFixed(1)} / ${whiteBlunder.b}`);
  // Black blunders: White's win chance rises 50 -> 90, so Black loses 40 points; White's perspective is flipped for Black.
  const blackBlunder = gameAccuracy([mv("w", 50, 50), mv("b", 50, 90)]);
  check("a Black blunder lowers Black only (win chance is flipped for Black)", near(blackBlunder.w, 100) && blackBlunder.b < 30, `${blackBlunder.w} / ${blackBlunder.b?.toFixed(1)}`);
  check("a side with only unanalysed moves stays null while the other is scored", (() => {
    const r = gameAccuracy([mv("w", 50, 50), mv("b", 50, undefined)]);
    return near(r.w, 100) && r.b === null;
  })());
  check("a mistake costs more than a small slip", gameAccuracy([mv("w", 50, 30)]).w < gameAccuracy([mv("w", 50, 45)]).w);
  check("a long game with one mistake is below perfect but above a game of mistakes", (() => {
    const clean = []; for (let i = 0; i < 20; i++) clean.push(mv(i % 2 ? "b" : "w", 50, 50));
    const one = clean.map((m, i) => (i === 4 ? mv("w", 50, 20) : m));
    const many = clean.map((m) => (m.color === "w" ? mv("w", 50, 35) : m));
    const a = gameAccuracy(one).w, b = gameAccuracy(many).w;
    return a < 100 && a > b && b > 0;
  })());
  check("positionKey ignores the move counters", positionKey("8/8/8/4k3/8/8/8/4K3 w - - 3 40") === positionKey("8/8/8/4k3/8/8/8/4K3 w - - 0 1"));

  // Real engine: 1.f3 e5 2.g4?? Qh4# -- White's two moves are bad, Black's are good.
  const game = new Chess();
  const winWhite = async (pos) => {
    if (pos.isCheckmate()) return pos.turn() === "w" ? 0 : 100;
    const r = await search(pos.fen(), "depth 10");
    const o = predict(r.info.score, pos.turn(), r.info.wdl);
    return (o.white + o.draw / 2) * 100;
  };
  const played = [];
  let before = await winWhite(game);
  for (const san of ["f3", "e5", "g4", "Qh4#"]) {
    const m = game.move(san);
    const after = await winWhite(game);
    played.push({ color: m.color, before, after });
    before = after;
  }
  const fm = gameAccuracy(played);
  check("fool's mate: White (f3, g4??) scores far below Black", fm.w !== null && fm.b !== null && fm.w < 60 && fm.b > fm.w + 20,
    `White ${fm.w?.toFixed(1)}% / Black ${fm.b?.toFixed(1)}%  (win% ${played.map((p) => p.after.toFixed(0)).join(" > ")})`);
}

engine.terminate?.();
console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll checks passed");
process.exit(failures ? 1 : 0);

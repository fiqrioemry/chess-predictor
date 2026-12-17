import { Chess, type Square } from "chess.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { Board } from "@/components/Board";
import { predict, type Prediction } from "@/engine/prediction";
import { StockfishEngine, type AnalysisUpdate } from "@/engine/stockfish";
import { OPTION_COUNT, pickSuggestions, type Rank } from "@/engine/suggestions";

const DEPTH = 14;
const MOVETIME_MS = 2500;
// Early iterations are noisy (arrows would jump around), so wait for a steadier depth.
const MIN_SUGGESTION_DEPTH = 8;

type EngineState = "loading" | "ready" | "error";
const GLYPH_PROMO = { w: { q: "♕", r: "♖", b: "♗", n: "♘" }, b: { q: "♛", r: "♜", b: "♝", n: "♞" } };

function gameOverPrediction(g: Chess): Prediction | null {
  if (g.isCheckmate()) {
    const whiteWon = g.turn() === "b";
    return { white: +whiteWon, draw: 0, black: +!whiteWon, whiteCp: whiteWon ? 10000 : -10000, label: whiteWon ? "White" : "Black" };
  }
  if (g.isDraw()) return { white: 0, draw: 1, black: 0, whiteCp: 0, label: "Draw" };
  return null;
}

function statusText(g: Chess) {
  if (g.isCheckmate()) return `Checkmate — ${g.turn() === "w" ? "Black" : "White"} wins`;
  if (g.isStalemate()) return "Draw by stalemate";
  if (g.isInsufficientMaterial()) return "Draw — insufficient material";
  if (g.isThreefoldRepetition()) return "Draw by repetition";
  if (g.isDraw()) return "Draw (50-move rule)";
  return `${g.turn() === "w" ? "White" : "Black"} to move${g.inCheck() ? " — check" : ""}`;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

export default function BoardPage() {
  // chess.js is the single source of truth. `version` bumps after every change to the game
  // (move, undo, reset) and drives re-render and re-analysis, even if the FEN repeats.
  const game = useRef(new Chess()).current;
  const [version, setVersion] = useState(0);
  const [selected, setSelected] = useState<Square | null>(null);
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null);
  const [animate, setAnimate] = useState(false);
  const [hoverRank, setHoverRank] = useState<Rank | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [engineState, setEngineState] = useState<EngineState>("loading");
  const [rawUpdate, setUpdate] = useState<AnalysisUpdate | null>(null);
  const engineRef = useRef<StockfishEngine | null>(null);

  useEffect(() => {
    const engine = new StockfishEngine();
    engineRef.current = engine;
    engine.whenReady().then(() => setEngineState("ready"), () => setEngineState("error"));
    return () => engine.terminate();
  }, []);

  const fen = game.fen();
  const over = game.isGameOver();
  // Belt and braces: never show an analysis that belongs to a different position.
  const update = rawUpdate && rawUpdate.fen === fen ? rawUpdate : null;

  // Re-analyse after every change; the previous search is stopped and its output discarded.
  useEffect(() => {
    const engine = engineRef.current;
    if (engineState !== "ready" || !engine) return;
    if (game.isGameOver()) { engine.stop(); return; }
    let cancelled = false;
    engine
      .analyse(game.fen(), { depth: DEPTH, movetimeMs: MOVETIME_MS, multipv: game.moves().length }, (u) => {
        if (cancelled) return;
        if (u.fen !== game.fen()) { console.warn("ignored analysis for another position", u.fen); return; }
        setUpdate(u);
      })
      .catch(() => !cancelled && setEngineState("error"));
    return () => { cancelled = true; engine.stop(); };
  }, [version, engineState, game]);

  const prediction = useMemo<Prediction | null>(() => {
    const final = gameOverPrediction(game);
    if (final) return final;
    return update ? predict(update.score, game.turn(), update.wdl) : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [update, version]);

  const suggestions = useMemo(
    () => (over || !update || (update.depth < MIN_SUGGESTION_DEPTH && !update.done) ? [] : pickSuggestions(update.lines)),
    [update, over],
  );
  const san = (s: { from: string; to: string; promotion?: string }) => {
    try { return new Chess(fen).move({ from: s.from, to: s.to, promotion: s.promotion }).san; } catch { return `${s.from}${s.to}`; }
  };

  const changed = (withAnimation: boolean) => {
    setAnimate(withAnimation); setSelected(null); setPromo(null); setUpdate(null); setHoverRank(null);
    setVersion((v) => v + 1);
  };

  const tryMove = (from: Square, to: Square, promotion?: string) => {
    try { game.move({ from, to, promotion }); changed(true); } catch { setSelected(null); }
  };

  const onSquare = (sq: Square) => {
    if (over || promo) return;
    if (selected) {
      const moves = game.moves({ square: selected, verbose: true }).filter((m) => m.to === sq);
      if (moves.length) {
        if (moves.some((m) => m.promotion)) setPromo({ from: selected, to: sq });
        else tryMove(selected, sq);
        return;
      }
    }
    const p = game.get(sq);
    setSelected(p && p.color === game.turn() && sq !== selected ? sq : null);
  };

  const targets = selected ? game.moves({ square: selected, verbose: true }).map((m) => m.to) : [];
  const history = game.history({ verbose: true });
  const last = history[history.length - 1];
  const turn = game.turn();

  const analysing = !over && engineState === "ready" && (!update || !update.done);
  const bars: [string, number, string][] = prediction
    ? [["w", prediction.white, "White"], ["d", prediction.draw, "Draw"], ["b", prediction.black, "Black"]]
    : [];
  const headline = !prediction ? null : prediction.label === "Draw" ? "Likely a draw" : `${prediction.label} is favoured`;

  return (
    <main className="app">
      <section className="board-col">
        <div className="board-wrap">
          <Board
            game={game} selected={selected} targets={targets} lastMove={last}
            moveKey={history.length} animate={animate} onSquare={onSquare}
            suggestions={suggestions} activeRank={hoverRank} flipped={flipped}
          />
          {promo && (
            <div className="promo" role="dialog" aria-label="Choose promotion piece">
              <div className="promo-card">
                {(["q", "r", "b", "n"] as const).map((p) => (
                  <button key={p} aria-label={p.toUpperCase()} onClick={() => tryMove(promo.from, promo.to, p)}>
                    {GLYPH_PROMO[turn][p]}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="toolbar">
          <div className={`turn ${over ? "over" : ""}`}>
            {!over && <i className={`chip ${turn}`} />}
            <strong>{statusText(game)}</strong>
          </div>
          <div className="actions">
            <button className="btn" onClick={() => setFlipped((f) => !f)} aria-pressed={flipped} title={`${flipped ? "White" : "Black"} at the bottom`}>⇅ Flip</button>
            <button className="btn" onClick={() => { if (game.undo()) changed(false); }} disabled={!history.length}>↶ Undo</button>
            <button className="btn primary" onClick={() => { game.reset(); changed(false); }}>New game</button>
          </div>
        </div>
      </section>

      <aside className="panel">
        <header>
          <h1>Prediction</h1>
          <span className={`pill ${engineState === "error" ? "err" : analysing || engineState === "loading" ? "busy" : ""}`}>
            {engineState === "error" ? "Engine failed to load" : engineState === "loading" ? "Loading engine…" : analysing ? "Analysing…" : over ? "Game over" : "Ready"}
          </span>
        </header>

        {prediction ? (
          <>
            <p className="headline">{headline}</p>
            <div className="stack" role="img" aria-label={bars.map(([, v, n]) => `${n} ${pct(v)}`).join(", ")}>
              {bars.map(([k, v]) => <div key={k} className={`seg ${k}`} style={{ flexGrow: v }} />)}
            </div>
            <div className="legend">
              {bars.map(([k, v, name]) => (
                <span key={k}><i className={`dot ${k}`} />{name} <b>{pct(v)}</b></span>
              ))}
            </div>
          </>
        ) : (
          <div className="skeleton" aria-hidden><div /><div /></div>
        )}

        <h2>Suggested moves</h2>
        <ul className="tiers">
          {Array.from({ length: OPTION_COUNT }, (_, i) => {
            const sg = suggestions.find((x) => x.rank === i + 1);
            const playable = !!sg && !over;
            return (
              <li key={i}>
                <button
                  className="tier"
                  disabled={!playable}
                  onMouseEnter={() => sg && setHoverRank(sg.rank)}
                  onMouseLeave={() => setHoverRank(null)}
                  onFocus={() => sg && setHoverRank(sg.rank)}
                  onBlur={() => setHoverRank(null)}
                  onClick={() => sg && tryMove(sg.from as Square, sg.to as Square, sg.promotion)}
                  title={sg ? "Click to play this move" : undefined}
                >
                  <i className="swatch" style={{ background: sg ? sg.tier.color : "var(--line)" }} />
                  <span className="tname">Option {i + 1}<small>{sg ? `${sg.tier.label} chance` : "—"}</small></span>
                  <span className="tmove">{sg ? <>{san(sg)} <b>{Math.round(sg.pct)}%</b></> : <small>{analysing && !over ? "…" : "—"}</small>}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="hint">Hover to highlight an arrow, click to play it. Options are ranked by the mover's chance of winning (win + half of draw).</p>
      </aside>
    </main>
  );
}

import { Chess, type Square } from "chess.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { Board } from "@/components/Board";
import { EvalBar } from "@/components/EvalBar";
import { GameOverDialog } from "@/components/GameOverDialog";
import { Icon } from "@/components/Icon";
import { MoveList } from "@/components/MoveList";
import { PlayerBar } from "@/components/PlayerBar";
import { PromotionPicker } from "@/components/PromotionPicker";
import { useAccuracy } from "@/hooks/useAccuracy";
import { predict, type Prediction } from "@/engine/prediction";
import { StockfishEngine, type AnalysisUpdate } from "@/engine/stockfish";
import { loadBook, type Book } from "@/engine/book";
import { pickSuggestions, type MoveClassId } from "@/engine/suggestions";
import { material } from "@/utils/material";

const DEPTH = 14;
const MOVETIME_MS = 2500;
// Early iterations are noisy (arrows would jump around), so wait for a steadier depth.
const MIN_SUGGESTION_DEPTH = 8;

type EngineState = "loading" | "ready" | "error";
const NO_BOOK: ReadonlyMap<string, string> = new Map();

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

function resultOf(g: Chess): { title: string; reason: string } {
  if (g.isCheckmate()) return { title: `${g.turn() === "w" ? "Black" : "White"} Won`, reason: "by checkmate" };
  if (g.isStalemate()) return { title: "Draw", reason: "by stalemate" };
  if (g.isInsufficientMaterial()) return { title: "Draw", reason: "by insufficient material" };
  if (g.isThreefoldRepetition()) return { title: "Draw", reason: "by repetition" };
  return { title: "Draw", reason: "by the 50-move rule" };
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
  const [hoverKind, setHoverKind] = useState<MoveClassId | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [resultClosed, setResultClosed] = useState(false);
  const [engineState, setEngineState] = useState<EngineState>("loading");
  const [rawUpdate, setUpdate] = useState<AnalysisUpdate | null>(null);
  const [book, setBook] = useState<Book | null>(null);
  const engineRef = useRef<StockfishEngine | null>(null);

  useEffect(() => {
    const engine = new StockfishEngine();
    engineRef.current = engine;
    engine.whenReady().then(() => setEngineState("ready"), () => setEngineState("error"));
    return () => engine.terminate();
  }, []);

  // The opening book loads in the background; until then (or if it fails) there are simply no Book moves.
  useEffect(() => {
    let off = false;
    loadBook().then((b) => !off && setBook(b), (e) => console.warn("opening book unavailable", e));
    return () => { off = true; };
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

  const bookMoves = useMemo(() => (book ? book.movesFor(fen) : NO_BOOK), [book, fen]);
  const suggestions = useMemo(
    () => (over || !update || (update.depth < MIN_SUGGESTION_DEPTH && !update.done) ? [] : pickSuggestions(update.lines, bookMoves)),
    [update, over, bookMoves],
  );
  const san = (s: { from: string; to: string; promotion?: string }) => {
    try { return new Chess(fen).move({ from: s.from, to: s.to, promotion: s.promotion }).san; } catch { return `${s.from}${s.to}`; }
  };

  const changed = (withAnimation: boolean) => {
    setAnimate(withAnimation); setSelected(null); setPromo(null); setUpdate(null); setHoverKind(null); setResultClosed(false);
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
  // White's win chance, handed to the accuracy tracker only once the analysis is steady (or the game is over).
  const steady = over || (!!update && (update.done || update.depth >= MIN_SUGGESTION_DEPTH));
  const accuracy = useAccuracy(history, fen, prediction && steady ? (prediction.white + prediction.draw / 2) * 100 : null);
  const last = history[history.length - 1];
  const turn = game.turn();

  const analysing = !over && engineState === "ready" && (!update || !update.done);
  const noSuggestionText = over
    ? "Game over"
    : engineState === "error"
      ? "Engine unavailable"
      : engineState === "loading"
        ? "Loading engine…"
        : "Thinking…";
  const bars: [string, number, string][] = prediction
    ? [["w", prediction.white, "White"], ["d", prediction.draw, "Draw"], ["b", prediction.black, "Black"]]
    : [];
  const headline = !prediction
    ? null
    : over
      ? prediction.label === "Draw" ? "Game drawn" : `${prediction.label} wins`
      : prediction.label === "Draw" ? "Likely a draw" : `${prediction.label} is favoured`;

  const mat = material(game);
  const sans = history.map((m) => m.san);
  const status = statusText(game);
  const result = over ? resultOf(game) : null;
  const newGame = () => { game.reset(); changed(false); };
  const undo = () => { if (game.undo()) changed(false); };
  const bar = (color: "w" | "b") => (
    <PlayerBar
      color={color}
      name={color === "w" ? "White" : "Black"}
      captured={mat.captured[color]}
      lead={color === "w" ? mat.diff : -mat.diff}
      active={!over && turn === color}
      accuracy={accuracy[color]}
    />
  );

  return (
    <main className="board-page">
      <section className="stage">
        <div className="stage-top">{bar(flipped ? "w" : "b")}</div>

        <div className="stage-eval">
          <EvalBar
            white={prediction ? prediction.white + prediction.draw / 2 : 0.5}
            cp={prediction?.whiteCp}
            flipped={flipped}
            pending={analysing}
          />
        </div>

        <div className="board-wrap">
          <Board
            game={game} selected={selected} targets={targets} lastMove={last}
            moveKey={history.length} animate={animate} onSquare={onSquare}
            suggestions={suggestions} activeKind={hoverKind} flipped={flipped}
          />
          {promo && (
            <PromotionPicker
              color={turn}
              to={promo.to}
              flipped={flipped}
              onPick={(p) => tryMove(promo.from, promo.to, p)}
              onCancel={() => setPromo(null)}
            />
          )}
          {result && !resultClosed && (
            <GameOverDialog
              title={result.title}
              reason={result.reason}
              onNewGame={newGame}
              onUndo={undo}
              onClose={() => setResultClosed(true)}
            />
          )}
        </div>

        <div className="stage-bottom">{bar(flipped ? "b" : "w")}</div>
      </section>

      <aside className="panel">
        <header className="panel-head">
          <h1>Prediction</h1>
          <span className={`pill ${engineState === "error" ? "err" : analysing || engineState === "loading" ? "busy" : ""}`}>
            {engineState === "error" ? "Engine failed to load" : engineState === "loading" ? "Loading engine…" : analysing ? "Analysing…" : over ? "Game over" : "Ready"}
          </span>
        </header>

        <section className="panel-block outcome">
          <p className={`status ${over ? "over" : ""}`}>{status}</p>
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
        </section>

        <section className="panel-block">
          <h2>Suggested moves</h2>
          <ul className="tiers">
            {suggestions.length === 0 ? (
              <li>
                <div className="tier idle" role="status">
                  <span className="badge" aria-hidden>…</span>
                  <span className="tmove"><small>{noSuggestionText}</small></span>
                </div>
              </li>
            ) : (
              suggestions.map((sg) => {
                const { kind } = sg;
                return (
                  <li key={kind.id}>
                    <button
                      className="tier"
                      disabled={over}
                      onMouseEnter={() => setHoverKind(kind.id)}
                      onMouseLeave={() => setHoverKind(null)}
                      onFocus={() => setHoverKind(kind.id)}
                      onBlur={() => setHoverKind(null)}
                      onClick={() => tryMove(sg.from as Square, sg.to as Square, sg.promotion)}
                      title={`${kind.label}${sg.opening ? ` · ${sg.opening}` : ""}: click to play this move`}
                    >
                      <span className="badge" aria-hidden style={{ background: kind.color, color: kind.textColor }}>
                        {kind.symbol}
                      </span>
                      <span className="tmove">{san(sg)}</span>
                      <span className="tname">{kind.label}<small>{sg.opening ?? kind.hint}</small></span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
          <p className="hint">Hover a move to highlight its arrow, click to play it. Book moves are opening theory; the others are rated by how much win chance they give up compared with the best move.</p>
        </section>

        <section className="panel-block moves-block">
          <h2>Moves</h2>
          <MoveList moves={sans} />
        </section>

        <footer className="controls">
          <button className="ctl" onClick={() => setFlipped((f) => !f)} aria-pressed={flipped} title={`${flipped ? "White" : "Black"} at the bottom`}>
            <Icon name="flip" /><span>Flip</span>
          </button>
          <button className="ctl" onClick={undo} disabled={!history.length}>
            <Icon name="undo" /><span>Undo</span>
          </button>
          <button className="ctl primary" onClick={newGame}>
            <Icon name="plus" /><span>New game</span>
          </button>
        </footer>
      </aside>
    </main>
  );
}

import { Icon } from "@/components/Icon";

interface Props {
  title: string;
  reason: string;
  onNewGame: () => void;
  onUndo: () => void;
  onClose: () => void;
}

/** Result card shown over the board when the game ends, like chess.com's game-over modal. */
export function GameOverDialog({ title, reason, onNewGame, onUndo, onClose }: Props) {
  return (
    <div className="result" role="dialog" aria-label="Game over">
      <div className="result-card">
        <button className="result-x" type="button" aria-label="Close" onClick={onClose}>
          <Icon name="close" size={18} />
        </button>
        <div className="result-head">
          <h2>{title}</h2>
          <p>{reason}</p>
        </div>
        <div className="result-body">
          <button className="btn big" type="button" onClick={onNewGame} autoFocus>
            New game
          </button>
          <button className="btn dark" type="button" onClick={onUndo}>
            Undo last move
          </button>
        </div>
      </div>
    </div>
  );
}

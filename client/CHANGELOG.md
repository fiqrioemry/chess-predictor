# Changelog (client)

One entry per change, newest at the bottom. Format:

```text
Update ke-N
git commit -m"description of change"
- bullet info about the change
```

---

Update ke-1
git commit -m"redesign UI/UX to follow the chess.com dark theme"

- Replace the light theme in index.css with a chess.com-style dark theme: dark surfaces, green buttons with a bottom "lip" shadow, cream/green board, yellow last-move and selected highlights, legal-move dots, capture rings and a red glow on check
- Board: coordinates now sit inside the squares, hovered target squares get a white outline, and sizes use container units (cqw) so the board scales with --board, which is derived from the window height and width
- Render pieces with the new Piece component (solid glyphs for both colours, outlined, with U+FE0E so the pawn is not shown as an emoji)
- Add AppLayout: signed-in shell with a left side navigation (brand, Analysis, user card), routed as a layout route in App.tsx; collapses to icons below 1280px and to a top bar below 900px
- Add PlayerBar (avatar, captured pieces, material lead, "To move") above and below the board, fed by the display-only utils/material.ts
- Add EvalBar next to the board (white share from the prediction, signed pawn value, follows the board orientation)
- Add PromotionPicker (piece column on the promotion file, click outside to cancel) replacing the centred dialog
- Add GameOverDialog ("Black Won / by checkmate", New game, Undo) shown over the board, can be closed
- Side panel rebuilt as one card: prediction headline and win/draw/loss bar, suggested moves as engine-line rows with coloured % badges, MoveList (auto-scrolls to the latest move), and a Flip / Undo / New game control strip with icons (Icon component, inline SVG)
- Headline now reads "<Side> wins" or "Game drawn" once the game is over instead of "is favoured"
- LoginPage restyled: dark card, brand mark, icons in the inputs, show/hide password toggle, large green "Log In" button; ForbiddenPage and index.html (title, theme-color) updated to match
- Update CLAUDE.md (folder structure, styling notes); no change to src/engine/, the auth flow or the API calls

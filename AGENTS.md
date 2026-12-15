<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Chess engine: the Stockfish worker files live in `public/stockfish/` and are reached only through `src/lib/chess/engine.ts` (one shared worker, searches queued). Why: the worker must be same-origin and holds one position at a time.
- `src/lib/chess/*` (except `engine.ts`) is pure logic with tests in `src/test/chess-rules.test.ts`; grading thresholds live in `quality.ts`, tier strength and coaching voice in `tiers.ts` and `coach.ts`. Why: rules stay testable without a browser.
- The trainer UI (`src/components/trainer/`) is browser-only: load it with `React.lazy` inside `<ClientOnly>`, never import it statically from a route. Why: the board and worker break server rendering.
- Engine scores are always White's point of view once they leave `engine.ts`. Why: one convention for the eval bar, grading and coaching.
- Colors passed to the board (squares, arrows) come from tokens in `src/styles.css` via `var(--…)` or `cssVar()`. Why: no hard-coded colors.
- Saved stats go through `src/lib/chess/stats-store.ts` (parse/serialize are pure and tested; only `loadStats`/`saveStats` touch `localStorage`), called from `Trainer.tsx`. Why: one storage key and one validation path for old or damaged data.
- Promotion: `pickMove` in `tactics.ts` decides when a piece choice is needed; the hook holds the pending choice and `Board.tsx` shows the picker. Why: the rule stays testable without the board.
- FEN Lab presets live in `src/lib/chess/presets.ts`. Why: tests check every preset is a legal position.

- Coach aids (CCA highlights, step hints, warnings) are built in `Trainer.tsx`'s `useBoardAids`/`PlayView`; `TestView.tsx` must never render them, the eval bar or per-move grades until its review opens. Why: the test mode is an unaided match.
- Hint, warning and review wording comes from `coach.ts` (`buildHint`, `reviewMove`); the post-game breakdown is `summarizeGame` in `game-review.ts`. A weak move pauses in the hook (`status: "warning"`) with the move already on the board. Why: text and rules stay testable, and the threat arrow is drawn on the real position.

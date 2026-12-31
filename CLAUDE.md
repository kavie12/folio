# Folio

Web app for logging watched movies and TV shows. React + Vite + TypeScript + Tailwind + React Query in `src/`, Supabase in `supabase/`, and a Cloudflare Worker in `worker/` that proxies TMDB. Setup, deployment and product rules: @README.md

The Firefox extension, Folio Tracker, is a separate repository, normally checked out next to this one as `../folio-tracker`.

## Commands

```bash
npm run dev                            # web app, http://localhost:5173
npm run dev:worker                     # TMDB proxy, http://localhost:8787
npm run check                          # types, lint, unit tests: run before every commit
npm run build                          # needs the three VITE_* variables, and fails without them
node --test test/episodes.test.ts      # one test file
npx supabase@3 db start && npx supabase@3 test db   # database tests, needs Docker
```

## Rules that are easy to break

- **The extension uses this backend directly.** It reads and writes `watch_history` and `continue_watching`, and calls the Worker's `/details`. Installed versions update later than the database, so a change must keep them working. Check `../folio-tracker/src/background/` before changing a column, trigger or route.
- **Schema changes are new migrations** (`npx supabase@3 migration new <name>`). Never edit one that is on `main`, and never change the schema in the dashboard.
- **The Up next page is called `continue` in the code and the database** (`continue_watching`, `useContinue`), in both apps. Only the interface text says "Up next". The Catch up page is `catchUp`.
- **The database enforces the Up next rules** with triggers and constraints, because two apps write to it. Change them there, not in the UI, and cover them in `supabase/tests/`. Every table has Row Level Security limited to its owner.
- **A progress with a season and no episode means that season is finished.** `nextEpisode` in `src/lib/episodes.ts` follows the same rule as `nextEpisodeAfter` in the extension's `src/shared/media.js`; change both together.
- **A TMDB id is only unique per type.** Identify a title by id and `mediaType` (`mediaKey`), never by id alone.
- **The TMDB token stays in the Worker.** Anything named `VITE_*` ends up in the public bundle.
- **The Worker only serves listed routes** and validates their input. Use `/batch` for many titles, at most 20 ids per call: the free plan limits subrequests.
- **Both `wrangler.jsonc` files are needed.** The root one is the web app, `worker/wrangler.jsonc` is the proxy. Without the root file, `wrangler deploy` tries to set the project up itself and fails.

## Conventions

- Layers: `src/api/` talks to Supabase and the Worker and maps rows to the types in `src/types/media.ts`; `src/hooks/` wraps that in React Query; pages and components use the hooks.
- Query keys start with the resource and the user id: `['continue', user?.id]`. Removals update the cache first and roll back on error, with a toast.
- Colours are the tokens in `src/index.css` (`bg-surface`, `text-mute`, `accent`), which cover both themes. Don't use raw colours or `dark:` variants.
- Reuse what exists before adding a component: `MediaGrid`, `Poster`, `SegmentedControl`, `States`, `ConfirmDialog`, `Toast`.
- Interface text is plain and in sentence case. Errors say what happened and what to do next.
- Tests use `node:test` and run TypeScript directly, so imports in `test/`, and in the files they load, need the `.ts` extension unless they are `import type`.

## Git

Work on `dev` and open a pull request to `main`. Merging deploys the database, the Worker and then the web app (`.github/workflows/deploy.yml`).

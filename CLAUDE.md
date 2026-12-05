# iloveppt (iloveppt.app)

AI presentation builder: agency-quality decks and PowerPoint exports that don't break.
The full plan, phases and checklist are in `PLAN.md`. Read it at the start of every task.

@AGENTS.md

## Commands
- `npm run dev` — dev server (needs Clerk keys in `.env.local`; Clerk v7 has no keyless mode)
- `npm run typecheck` — TypeScript, no emit
- `npm test` — Vitest unit tests
- `npm run lint`
- `npm run db:push` / `db:generate` / `db:studio` — drizzle-kit (needs `DATABASE_URL`)
- `npm run test:visual` — Playwright screenshots of every slide vs `tests/visual/__snapshots__`, plus PDF export checks (builds and serves on :3100)
- `npm run test:visual:update` — approve new snapshots, only after an intended visual change (look at them first)
- `npm run test:fidelity` — export fidelity: sample decks → PPTX → LibreOffice → PNG vs the editor snapshots (needs `soffice` + `pdftoppm`)
- `npm run export:samples` — sample decks → `previews/pptx/*.pptx`
- `npm run worker` — background worker (pg-boss jobs) against `.env.local`; health on :8080
- `npm run preview:slides [-- filter]` — render slides to `previews/*.png` + `index.html` (needs the app running on :3000)

Run `npm run typecheck`, `npm run lint` and `npm test` before finishing any task.
Run `npm run test:visual` too when a change touches anything under `src/slides/`.

## Stack notes (versions differ from older training data)
- Next.js 16: middleware is `src/proxy.ts`. Check `node_modules/next/dist/docs/` before using a Next API.
- Next 16.5 has **Cache Components** on: anything reading the request (auth, cookies, params, DB) must sit inside `<Suspense>` or the build fails. Keep the page shell static and stream the data part.
- Clerk `@clerk/nextjs` v7: `clerkMiddleware()` in proxy with **no route matching** (`createRouteMatcher` is deprecated). Protect at the resource: call `requireUserId()` / `getOwnedX()` in every page, route and action. `auth()` is async, `<Show when="signed-in">`, webhooks via `verifyWebhook` from `@clerk/nextjs/webhooks`.
- Zod v4, Drizzle ORM with `drizzle-orm/neon-http`.
- Storage: `getStorage()` in `src/lib/storage.ts` (R2 via S3 client; local `.exports/` only outside production). Exported files must be deleted with their deck/account (`src/lib/exportFiles.ts`).
- Jobs: pg-boss v12 in `src/jobs/`. Needs Neon's direct (non-pooler) URL (`directDatabaseUrl()`). Worker code must not import Clerk (`@/lib/auth`); use session-free helpers like `src/lib/generationStore.ts` that scope by the stored user id.
- AI: `@anthropic-ai/sdk` v1. All LLM calls go through `generateStructured()` in `src/ai/client.ts` (tiers: strong = `claude-opus-5-5`, cheap = `claude-haiku-5-5`). Don't call the SDK directly elsewhere. It uses `beta.messages.create` + `betaZodOutputFormat` and validates with Zod itself, because `messages.parse` throws on a refinement failure and loses the usage we must log.

## Rules
1. **One slide JSON format drives everything** (editor, AI, quality check, exports). `src/slides/schema.ts` is the source of truth.
2. Layouts and exporters use **design tokens** from `src/slides/tokens.ts` only. No hard-coded sizes or hex colors in layouts.
   Every layout in `src/slides/layouts/` has a twin exporter in `src/export/pptx/layouts.ts`: change both together.
   Chart geometry lives in `src/slides/chartGeometry.ts`, shared by the editor chart and the PPTX chart. Run `npm run test:fidelity` after touching either side.
3. Every query on user data goes through the ownership helpers in `src/lib/auth.ts` (`requireUserId`, `getOwnedDeck`, …). Never query user-owned tables by ID alone.
4. Never trust `slides` from the DB or the AI without `DeckSchema.parse()`.
5. Validate all external input (API bodies, AI output, webhooks) with Zod. Verify every webhook signature.
6. AI calls: structured output, one retry with the validation error, log cost to `usage_events`, prompts live in `src/ai/prompts/`.
7. Never shrink slide text below the type scale (min 20px).
8. Work one PLAN.md checklist item per session; tick it when done and commit.

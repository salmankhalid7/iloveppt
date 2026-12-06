# iloveppt: Development Plan

> **iloveppt.app** — an AI presentation builder that produces **agency-quality decks** and **PowerPoint files that don't break**.
> Plan written December 2026. Prices and limits of third-party services were checked then and should be rechecked before you rely on them.

---

## 1. Product summary

### The problem
Gamma (the market leader) is fast but has well-known weaknesses:

| # | Gamma problem | Root cause |
|---|---|---|
| 1 | PowerPoint (PPTX) export breaks: fonts, sizes, charts, layout | Gamma decks are scrolling web cards, not fixed 16:9 slides |
| 2 | Bullets exported as separate text boxes | Each element is placed independently |
| 3 | Every deck "looks like a Gamma deck" | A small fixed set of card layouts |
| 4 | AI edits rewrite parts you liked | No way to limit an edit to one sentence or element |
| 5 | AI mixes up numbers and repeats sentences | Content isn't tied to the source document |
| 6 | Dense content (big tables, diagrams) gets flattened into bullets | No real tables or diagrams |
| 7 | Credits run out fast and unpredictably | Usage-based credits, cost not shown upfront |
| 8 | One-time free credits, surprise billing after trials | Pricing and billing practices |
| 9 | Content used for AI training by default on individual plans | Data policy |

### Our answer
1. **Slide-native from day one.** Fixed 1920×1080 slides whose data maps one-to-one to PowerPoint, so export works by design.
2. **AI writes, code designs.** The AI only fills structured content. A designer-made layout system controls how everything looks.
3. **Scoped AI edits.** Select a sentence or element, and the AI changes only that, shown as a diff you accept or reject.
4. **Source-grounded numbers.** Every number links back to the sentence in the source document it came from.
5. **Honest pricing.** Cost shown before each AI action, a monthly free tier, no card needed for a trial, one-click cancel, **no training on user content**.

### Target customer (first)
**Consultants, small agencies and startup founders** who must deliver polished, on-brand decks, often as editable PowerPoint files. They pay more than students and feel Gamma's export problem the most.

### What we are NOT building in v1
- Websites, documents or social posts (Gamma does these; we stay focused on decks)
- Real-time multiplayer editing
- Mobile apps
- Offline mode
- Our own AI models

---

## 2. Business plan in parallel with the code

Coding is only part of the work. Run these alongside development.

### Track A: Test demand (start in week 1)
1. Landing page on **iloveppt.app** with one promise: *"AI decks that export to an editable PowerPoint that doesn't break, in your client's own template."*
2. Show a before/after image, a visible price, and an "early access" form (email + "what tool do you use and what annoys you most?").
3. Bring 300–500 targeted visitors via Reddit (r/consulting, r/powerpoint, r/presentations, following each subreddit's rules), LinkedIn posts and personal messages, Indie Hackers and X.
4. Have 10–15 short calls. Ask about past behavior, not opinions.
5. Ask for money: a refundable founding-member pre-sale, or a deck made by hand for $20–50.
6. **Decision rule:** 10%+ signup rate and 5+ paying people → keep building. Signups but no payments → sharpen the problem or audience. Under 3% → change the message and test again.

### Track B: Deck design service (start in week 2)
- Sell "agency-quality pitch deck in 48 hours" on Fiverr, Upwork and LinkedIn.
- Use any tools at first. Move clients onto our own engine from Phase 2 onward.
- Every manual fix you make → write it down as a new rule or layout idea. This becomes product input.

### Income target
$100/day ≈ $3,000/month ≈ $4,000/month gross after fees and AI costs.
- SaaS: ~110 customers at $39, or ~220 at $19.
- Service: ~10 decks/month at $300 (once you have a portfolio and reviews).

---

## 3. Tech stack (decided)

| Part | Choice | Why |
|---|---|---|
| Framework | **Next.js 16 (App Router) + React 19 + TypeScript** | One language for everything. Note: in Next 16, middleware is `src/proxy.ts` |
| Styling | **Tailwind CSS 4** (app UI only; slides use tokens) | Came with the scaffold |
| Login | **Clerk** (`@clerk/nextjs` v7) | Free up to 50,000 monthly retained users (Dec 2026) |
| Database | **PostgreSQL on Neon** | Free plan for development; Launch plan is pay-per-use with no minimum |
| ORM | **Drizzle ORM + drizzle-kit** | Lightweight and type-safe |
| Validation | **Zod** (v4) | Validates slide JSON, AI output, API input |
| File storage | **Cloudflare R2** (S3-compatible) | No download (egress) fees |
| AI text | LLM API with **structured JSON output** | Cheap model for writing; stronger model for planning and quality checks |
| AI images | An image-generation API (choose in Phase 5) | Metered, since this is the expensive part |
| PPTX export | **PptxGenJS** | Native text boxes, tables and charts |
| PDF export, screenshots | **Playwright** (headless Chromium) | Same renderer as the editor |
| Export check | **LibreOffice (headless)** | Opens our PPTX like a real user's app would |
| Background jobs | **pg-boss** (job queue stored in Postgres) | No extra service to pay for |
| Payments | **Paddle** (merchant of record) or Lemon Squeezy | Stripe does not support businesses registered in Pakistan |
| Hosting | **Vercel** (web app, domain iloveppt.app) + **Railway or Fly.io** (export/render worker) | Playwright and LibreOffice don't run well on Vercel |
| Tests | **Vitest** (unit) + **Playwright** (visual + end-to-end) | |
| Errors | Sentry (free tier) | Add in Phase 6 |

---

## 4. Architecture

```
Browser (Next.js app)
  ├── Editor: renders slides from JSON at 1920×1080, scaled to fit
  └── Calls server actions / API routes
        │
Next.js server (Vercel)
  ├── Clerk auth + ownership checks on every query
  ├── AI pipeline: brief → outline → content → layout → fit
  ├── Drizzle → Neon Postgres (users, decks, versions, usage)
  └── Enqueues jobs (pg-boss) for slow work
        │
Worker (Railway/Fly)
  ├── Render slides → PNG (Playwright)   → quality check
  ├── Export PPTX (PptxGenJS) and PDF    → upload to R2
  └── Export check (LibreOffice render vs editor render)
```

### The core rule
**One slide JSON format drives everything:** the editor, the AI, the quality check and every export.
Layouts only use **design tokens**. No layout invents its own sizes or colors.

### Folder structure
```
iloveppt/
├── CLAUDE.md                     # rules Claude Code follows
├── PLAN.md                       # this file
├── drizzle.config.ts
├── src/
│   ├── proxy.ts                  # clerkMiddleware (Next 16 "middleware"); no route matching
│   ├── app/
│   │   ├── (marketing)/          # landing page, pricing
│   │   ├── dashboard/            # list of decks (protected)
│   │   ├── decks/[id]/           # editor (protected)
│   │   ├── demo/                 # public sample deck
│   │   └── api/
│   │       ├── webhooks/clerk/   # sync users
│   │       ├── webhooks/paddle/  # sync plans
│   │       └── ...
│   ├── db/
│   │   ├── schema.ts             # Drizzle tables
│   │   └── index.ts              # Drizzle + Neon client
│   ├── lib/
│   │   ├── auth.ts               # requireUserId(), getOwnedDeck()
│   │   ├── usage.ts              # credits, limits
│   │   └── storage.ts            # R2 upload / signed URLs
│   ├── slides/
│   │   ├── schema.ts             # Zod slide + deck schema (source of truth)
│   │   ├── tokens.ts             # grid, spacing, type scale, color roles, style families
│   │   ├── layouts/              # one React component per layout
│   │   ├── SlideView.tsx         # slide type → layout
│   │   ├── ScaledSlide.tsx       # scale 1920×1080 to the screen
│   │   └── fit.ts                # text measurement and overflow detection
│   ├── ai/
│   │   ├── client.ts             # LLM wrapper: model routing, retries, cost logging
│   │   ├── prompts/              # one file per pipeline stage
│   │   ├── outline.ts            # stage 2
│   │   ├── content.ts            # stage 3
│   │   ├── selectLayout.ts       # stage 4
│   │   ├── scopedEdit.ts         # edit only a selection
│   │   └── critic.ts             # stage 5 quality check
│   ├── export/
│   │   ├── pptx/                 # one exporter per layout, sharing tokens
│   │   └── pdf.ts
│   └── components/               # editor UI pieces
├── worker/                       # job handlers (render, export, check)
├── scripts/
│   └── preview-slides.ts         # render slides to PNG (npm run preview:slides)
└── tests/
    ├── unit/
    ├── visual/                   # screenshot comparisons per layout
    └── export/                   # PPTX fidelity tests
```

---

## 5. Data model (Postgres via Drizzle)

| Table | Key columns | Notes |
|---|---|---|
| `users` | `id` (Clerk user ID, PK), `email`, `plan`, `created_at` | Synced by Clerk webhook; also upserted on first deck creation |
| `decks` | `id` (uuid), `user_id` → users, `title`, `style_family`, `brand_kit_id`, `slides` (jsonb), `source_doc_id`, `created_at`, `updated_at` | `slides` validated with Zod on every read and write |
| `deck_versions` | `id`, `deck_id`, `slides` (jsonb), `reason` ("ai_generate", "ai_edit", "manual"), `created_at` | Snapshot before every AI change, so one-click revert works |
| `source_docs` | `id`, `user_id`, `filename`, `text` (extracted), `r2_key`, `created_at` | Used for grounding numbers |
| `brand_kits` | `id`, `user_id`, `name`, `primary`, `accent`, `font_heading`, `font_body`, `logo_r2_key` | From a logo, URL or manual input |
| `templates` | `id`, `user_id`, `name`, `r2_key`, `layout_map` (jsonb) | Imported client .pptx/.potx (Phase 7) |
| `exports` | `id`, `deck_id`, `format` (pptx/pdf), `status`, `r2_key`, `error`, `created_at` | Filled by the worker |
| `usage_events` | `id`, `user_id`, `action`, `credits`, `model`, `input_tokens`, `output_tokens`, `cost_usd`, `created_at` | Every AI call is logged with its real cost |
| `subscriptions` | `user_id`, `provider` (paddle), `provider_customer_id`, `provider_subscription_id`, `plan`, `status`, `current_period_end` | Synced by payment webhook |

**Rules**
- Every query on user data goes through `getOwnedX()` helpers in `src/lib/auth.ts` that filter by the signed-in user's ID.
- Never trust `slides` from the database or the AI without `DeckSchema.parse()`.

---

## 6. Slide system (the most important part)

### 6.1 Slide schema
A Zod discriminated union on `type`. Each type has **hard limits** that keep slides clean:

| Rule | Limit |
|---|---|
| Action title (full-sentence point) | ≤ 14 words |
| Title slide title | ≤ 10 words |
| Bullets per slide | ≤ 3 (≤ 4 for dense types) |
| Words per bullet | ≤ 15 |
| Stat value | ≤ 8 characters |
| Slides per deck | ≤ 60 |

Example:
```json
{
  "id": "s2",
  "type": "big_stat",
  "title": "Customers cut technician idle time by 52% in their first quarter",
  "stat": { "value": "52%", "label": "less idle time per technician" },
  "points": ["Measured across 140 utility companies over 90 days"],
  "source": "Customer data, Q3 2026"
}
```

### 6.2 Design tokens
- **Canvas:** 1920 × 1080
- **Grid:** 12 columns, 120px outer margins, 32px gutters
- **Spacing:** multiples of 8px only
- **Type scale:** stat 240 / display 104 / title 60 / heading 36 / body 28 / label 22 / caption 20. Nothing smaller than 20px on a slide.
- **Fonts:** max 2 per deck (heading + body)
- **Colors by role:** background, surface, text, muted, primary, accent, rule. Layouts use roles, never hex values.

### 6.3 Style families
Same layouts, different tokens, so decks don't look alike:
1. `consulting`: white, deep blue, warm accent, very restrained
2. `editorial_dark`: dark background, gold and sage accents
3. `minimal_swiss` (Phase 5): black/white, huge type, strict grid
4. `bold_startup` (Phase 5): saturated brand color blocks
5. `soft_corporate` (later): light neutrals, rounded imagery

### 6.4 Layout library (build in this order)
| Phase | Layouts |
|---|---|
| 1 | `title`, `big_stat`, `three_points`, `section_divider`, `statement` (one big sentence) |
| 1 | `two_column_compare`, `timeline` (3–5 steps), `chart_takeaway` (one chart + one insight), `quote`, `closing_ask` |
| 2–5 | `team`, `pricing_tiers`, `table` (auto-splits across slides), `process_steps`, `image_left_text_right`, `logo_wall`, `problem_solution`, `market_size` (TAM/SAM/SOM), `roadmap`, `agenda` |

Target: **15 layouts for launch**, 30–50 later. Ideally a hired designer creates them in Figma first.

### 6.5 Text fitting rule
Measure text using real font metrics in the rendered layout. If it overflows:
1. Ask the AI to **shorten** that field (up to 2 tries).
2. If still too long, switch to a roomier layout.
3. **Never shrink text below the type scale.**

---

## 7. AI pipeline

### Stages
| # | Stage | Model tier | Input → Output |
|---|---|---|---|
| 1 | **Brief** | none | Form: source doc, audience, goal, slide count, style family, brand kit |
| 2 | **Story planner** | strong | Brief + doc → outline JSON: slide list with `type`, action title, key point and `source_refs` |
| 3 | **Content writer** | cheap | One call per slide (run in parallel) → slide JSON validated by Zod |
| 4 | **Layout selector** | code (no AI) | Type + content amount → layout; no same layout twice in a row |
| 5 | **Fit** | cheap | Overflowing fields → shortened text |
| 6 | **Quality check** | code + strong vision model | Rendered PNGs → issues list → targeted fixes (max 2 rounds) |

### Rules for every AI call
- Use **structured output** (JSON schema from Zod). On a validation failure, retry once and include the error message.
- Log model, tokens and real cost to `usage_events`.
- Keep the user's content out of training: use API settings and providers that don't train on API data, and say so in the privacy policy.
- Put prompts in `src/ai/prompts/` as versioned files, not inline strings.

### Source grounding
- Split the source doc into numbered sentences.
- The planner and writer must cite sentence IDs for every number they use.
- Code check: every number on a slide must appear in a cited sentence. If not, flag it in the editor as "unverified number".

### Quality-check list
Code checks: text overflow, overlapping elements, color contrast (WCAG AA), font size ≥ minimum, duplicate sentences across slides, unverified numbers, layout repeated 3+ times in a row.
Vision check: "Is there one clear focal point? Is anything misaligned or crowded? Does the slide match its title?"

### Scoped AI edit
- User selects: a text field, a slide, or a set of slides.
- The AI receives **only the selected fields** plus read-only context, and returns only those fields.
- The editor shows a diff: **Accept / Reject**.
- Locked elements are never sent as editable.
- A `deck_versions` snapshot is saved before applying.

---

## 8. Export

### PPTX
- One exporter function per layout, reading the **same tokens** as the React layout.
- Text uses real text boxes with **one box per idea**; bullets are paragraphs with bullet formatting.
- Tables are native tables; charts are native, editable charts.
- Theme colors are stored as exact hex values.
- Fonts: use the deck's fonts and set a fallback mapping (for example Inter → Arial) so files open cleanly on any computer.

### PDF
Playwright renders each slide at 1920×1080 and combines them into one PDF.

### Fidelity test (runs in CI)
1. Export the sample decks to PPTX.
2. Convert PPTX → PDF → PNG with LibreOffice.
3. Compare with the editor's PNGs (pixel diff, a small tolerance for font rendering).
4. The test fails if any slide differs more than the threshold.

This test proves our main promise, so keep it green.

---

## 9. Pricing and billing (hypothesis; check during demand testing)

| Plan | Price | Includes |
|---|---|---|
| Free | $0 | 3 decks/month (refreshes monthly), watermark, PDF export |
| Pro | ~$19/mo | Unlimited text generation and edits (fair use), PPTX export, 2 brand kits, monthly image allowance |
| Business | ~$39/mo | Client template import, unlimited brand kits, source grounding, priority export |
| Agency | ~$79/mo | 3 seats, client workspaces |

Billing rules:
- Show the credit cost **before** each AI action that costs credits.
- Images and full regenerations use credits. Text edits don't.
- No card needed for a trial. Email 3 days before any charge. Cancel in one click in settings.
- Keep AI cost per paying user under ~30% of what they pay. Watch `usage_events` weekly.

---

## 10. Security and privacy
- Ownership check on every read and write (shared helpers only).
- Validate all input with Zod; never pass raw user input into SQL.
- Store files in R2 with private buckets and short-lived signed URLs.
- Rate-limit AI endpoints per user (simple Postgres counter at first).
- Verify every webhook signature (Clerk, Paddle).
- Never train on user content. Users can delete a deck or their whole account, and the data is really deleted.
- A public security page from launch. SOC 2 later, once there's revenue.

---

## 11. Development phases

Each phase has tasks sized for **one Claude Code session each**, and a clear "done when".
Estimates assume one developer at ~20 hours/week. Expect real time to be 1.5–2× longer.

### Phase 0: Setup (week 1)
- [x] Create the Next.js + TypeScript project (code done 2026-12-04)
- [x] Push to GitHub (private repo salmankhalid7/iloveppt)
- [x] Create Clerk and Neon accounts; fill in `.env.local` (R2 deferred to Phase 3). Note: ISP blocks Clerk dev hosts containing "mature"; current dev app is direct-albacore-5933
- [x] Add Drizzle with `users` and `decks` tables (code done)
- [x] Run `npm run db:push` against Neon (sign-up → users row verified locally 2026-12-04)
- [x] Clerk proxy + per-page auth on `/dashboard` and `/decks`; Clerk webhook → `users` (code done)
- [ ] Register the webhook URL in the Clerk dashboard (`https://iloveppt.app/api/webhooks/clerk`, events `user.created`, `user.updated`, `user.deleted`)
- [x] `src/lib/auth.ts` with `requireUserId()` and `getOwnedDeck()`
- [ ] Deploy to Vercel and point **iloveppt.app** at it
- **Done when:** you can sign in, a user row appears in Postgres, and the app is live on iloveppt.app.

### Phase 1: Design engine (weeks 2–4)
- [x] `src/slides/schema.ts`: Zod slide and deck schemas with hard limits (10 Phase 1 slide types; `getOwnedDeck` parses slides)
- [x] `src/slides/tokens.ts`: grid, spacing, type scale, colors, `consulting` + `editorial_dark` (WCAG AA contrast enforced by tests; `src/slides/color.ts` helpers)
- [x] `ScaledSlide` + `SlideView` (layout registry with placeholders, self-hosted fonts, `/demo` gallery)
- [x] Layouts: `title`, `big_stat`, `three_points`, `section_divider`, `statement` (title/section_divider have no `source` field)
- [x] Layouts: `two_column_compare`, `timeline`, `chart_takeaway`, `quote`, `closing_ask` (column/bar/line/pie charts; pie ≤ 5 slices; closing_ask has no `source`)
- [x] 3 hand-written sample decks (pitch, consulting report, sales proposal) in `src/slides/samples/`, shown on `/demo`
- [x] `scripts/preview-slides.ts` → PNGs; visual tests with Playwright snapshots (56 slides, zero-pixel tolerance; `/render/*` bare slide routes)
- [x] `/demo` page shows the sample decks; `/dashboard` lists the user's decks (thumbnails, start from a sample, two-step delete; deck page shows its slides)
- **Done when:** the sample decks look agency-made in both style families. Show them to 3 people who make decks for a living.

### Phase 2: AI pipeline (weeks 4–6)
- [x] `src/ai/client.ts`: model routing, structured output, retry, cost logging to `usage_events` (strong = Opus 5.5 with refusal fallbacks, cheap = Haiku 5.5)
- [x] Source doc upload (PDF, DOCX, text, paste) → extracted text → `source_docs` (`/sources`; 4 MB cap until R2 direct upload; original file not stored yet)
- [x] Story planner (stage 2) with source sentence IDs (`src/ai/planOutline.ts`; sentence splitter + number grounding in `src/ai/`; not yet run against the real API)
- [x] Content writer (stage 3), one call per slide in parallel (`src/ai/content.ts`; planned titles/layouts kept; grounded numbers incl. chart values; plain fallback slide on failure)
- [x] Layout selector (stage 4) (`src/slides/layoutSelect.ts`: variants by content amount, no repeats; new variants three_points rows, statement emphasis)
- [x] `src/slides/fit.ts` + shortening loop (stage 5) (fontkit metrics match Chromium within 1px; AI shorten x2 → roomier variant → report; never shrinks text)
- [x] "New deck" flow: brief form → progress screen → deck opens (`/decks/new`; pipeline via `after()` with maxDuration 300 until the Phase 3 worker; stale detection; one generation at a time per user)
- [x] Unverified-number check (`verifySlide` in `src/ai/grounding.ts`; Sources panel per slide links numbers to cited sentences, flags the rest)
- **Done when:** pasting a 2,000-word memo produces a good 10–15 slide deck in under 2 minutes, and every number links to its source.

### Phase 3: Export (weeks 6–8)
- [x] Worker service with pg-boss (`worker/index.ts`, `npm run worker`, `Dockerfile.worker`; deck generation runs as a job when `WORKER_ENABLED=1`; tested locally against Neon)
- [ ] Deploy the worker to Railway or Fly (needs your account; set DATABASE_URL, ANTHROPIC_API_KEY; then WORKER_ENABLED=1 on Vercel)
- [x] PPTX exporter for every layout (shared tokens) (`src/export/pptx/`: scene per layout → PptxGenJS; native text boxes, bulleted paragraphs, native editable charts; baselines corrected to within ~3px of the editor in LibreOffice)
  - Known gap: Playfair's lining numerals can't be switched on in a .pptx, so editorial-dark numbers show old-style figures in PowerPoint
- [x] PDF export (`src/export/pdf.ts`: Chromium prints `/print/[deckId]` via a signed 10-minute link, vector text + embedded fonts, lining numerals kept; `/print/sample/[slug]` for tests)
- [x] Upload to R2 + download links; `exports` table (`src/lib/storage.ts`: R2 with 5-minute signed links, local `.exports/` in dev; export-deck job; Export panel on the deck page; files deleted with deck/account)
- [ ] Create the R2 bucket and keys, set R2_* on the web app and worker (needs your Cloudflare account)
- [x] Fidelity test with LibreOffice in CI (`npm run test:fidelity`: 60 slides, PPTX → LibreOffice → PNG vs editor snapshots, max 2.5% differing pixels; worst today 2.07%; `.github/workflows/ci.yml`)
- [ ] Add Clerk keys as GitHub repository secrets so the visual/PDF CI job runs
- **Done when:** exports open cleanly in PowerPoint and Google Slides (via import), and the fidelity test passes for all sample decks.

### Phase 4: Editor (weeks 8–10)
- [x] Slide sidebar: reorder, duplicate, delete
- [x] Click to edit text inline; live limit warnings (word counts) (`src/editor/fields.ts` limits + `src/slides/editing/`; over-limit text is never saved; each save re-runs the fit and number checks)
- [x] Switch layout for a slide (only compatible layouts shown) (`src/editor/layouts.ts`: variants that fit, plus type changes that keep every word; previewed with the slide's own content)
- [x] Scoped AI edit with diff (Accept/Reject) (`src/ai/scopedEdit.ts`, prompt `scoped-edit-v1`: a field, a slide or the deck; only unlocked fields are editable; limits and "no new numbers" enforced with one retry; word diff with per-change accept; snapshot before applying; 60 edits/hour per user)
- [x] Lock elements (`src/editor/locks.ts`: lock a field or the whole slide against AI changes; stored as `locked` path keys on the slide; locks follow bullets and layout changes)
- [x] Undo/redo + version history from `deck_versions` (`src/editor/history.ts`, Ctrl+Z / Ctrl+Shift+Z; versions as generated, before AI edits and restores, and a checkpoint every 10 minutes; 50 kept per deck; `src/lib/versionStore.ts`)
- [x] Autosave (`src/editor/autosave.ts`: every change saved in order with a version check; changes during a save collapse into one; offline retries with backoff and on reconnect; warns before leaving with unsaved changes)
- **Done when:** you can finish a client deck from the service track entirely in the editor.

### Phase 5: Quality and branding (weeks 10–12)
- [x] Quality-check loop (code checks + vision check, max 2 fix rounds) (`src/quality/`: overflow, overlap, margins, contrast, font size, repeats, unverified numbers from the export geometry; vision `vision-v1` on rendered slides; fixes via scoped edit so locks hold; runs in generation, in the worker after save, and from the editor's Quality check panel)
- [x] Brand kit: manual colors and fonts, logo upload, "extract colors from website URL" (`brand_kits` table, /brand-kits page with live preview, brand picker on the deck page; colours kept WCAG AA readable; logo on title and closing slides in editor, PDF and PPTX; website colours via an SSRF-guarded fetch)
- [x] Style families `minimal_swiss` and `bold_startup` (tokens only, WCAG AA checked; sample decks "Board update" and "Launch plan"; 113 visual snapshots, fidelity 107/107)
- [x] 5 more layouts (aim for 15+) (15 now: `agenda`, `problem_solution`, `process_steps`, `market_size`, `pricing_tiers`, each with a PPTX twin, fit fields, editor limits and AI guidance; 138 visual snapshots, fidelity 132/132)
- [ ] AI image generation with a locked style prompt per deck (metered) — needs an image-generation provider and account (Anthropic models don't generate images)
- **Done when:** decks for two different brands don't look alike, and the quality check catches deliberately broken test slides.

### Phase 6: Launch (weeks 12–14)
- [ ] Paddle (or Lemon Squeezy) checkout, webhook → `subscriptions`, plan limits
- [x] Credit display before actions; usage page (`src/lib/plans.ts` ledger in usage_events: charged at start, refunded on failure; shown on the New deck form; /usage)
- [x] Monthly free tier; watermark on free exports (Free: 3 AI decks a month, PDF only, watermark, no brand kits; limits in one `PLANS` table; `npm run plan:set` until billing is connected)
- [ ] Billing settings: cancel in one click, invoices; reminder emails
- [x] Landing page, pricing page, privacy policy, terms, security page (privacy and terms are drafts: have them reviewed before launch; mailboxes hello@, privacy@, security@ need setting up)
- [ ] Sentry; basic analytics (signups, decks created, exports, conversions) — first-party analytics done (`analytics_events`: signup, waitlist_joined, deck_generated, deck_from_sample, export_done); Sentry needs your account
- [x] Private beta for the waitlist (`waitlist` table and form on the landing and pricing pages; `BETA_GATE=1` lets in only invited emails (`invited_at`) or `BETA_ALLOW`; enforced on deck creation)
- **Done when:** a stranger pays you.

### Phase 7: After launch (priority order, based on feedback)
1. Client template import (.pptx/.potx → map their layouts) — the key feature for consultants
2. Native tables that split across slides; diagrams and org charts from text
3. Direct Google Slides export via API
4. Speaker notes and rehearsal mode
5. Share links with view analytics
6. Team workspaces and seats

---

## 12. Testing strategy
| Type | Tool | What |
|---|---|---|
| Unit | Vitest | Schema limits, layout selector, fit logic, credit math, ownership helpers |
| Visual | Playwright screenshots | Every layout × every style family vs approved snapshots |
| AI | Vitest + saved fixtures | Run the pipeline on 5 fixed source docs; check schema validity, no unverified numbers, no duplicates |
| Export | LibreOffice + pixel diff | PPTX fidelity per layout |
| End-to-end | Playwright | Sign in → new deck → edit → export |

Run unit, visual and export tests on every push (GitHub Actions).

---

## 13. Metrics to watch
- Visitor → signup rate
- Signup → first deck created
- First deck → first export (the real "it worked" moment)
- Free → paid conversion
- Monthly churn
- AI cost per active user vs revenue per user
- Export complaints (should be near zero; it's our promise)

---

## 14. Risks
| Risk | Mitigation |
|---|---|
| Decks still look generic | Hire a designer for layouts; add style families; test with real deck-makers |
| AI costs eat the margin | Cheap models for writing, meter images, log every call's cost |
| Export breaks for some layouts | One exporter per layout + fidelity test in CI |
| Too few customers find us | Demand testing first; service track; content about Gamma's known problems |
| Solo burnout / scope creep | Stick to the phase list; ship Phase 6 before adding Phase 7 features |
| Payment provider rejects or delays approval | Apply to Paddle early (Phase 3); keep Lemon Squeezy as backup |

---

## 15. Working with Claude Code
1. `PLAN.md` and `CLAUDE.md` live in the project root. Claude Code reads `CLAUDE.md` automatically.
2. Work **one checklist item per session**. Start with: *"Read PLAN.md. We're on Phase X, task Y. Plan it first, then build it."*
3. Ask Claude Code to write tests with each task and run `npm run typecheck` and the tests before finishing.
4. Tick the checkbox in `PLAN.md` when a task is done, and commit after each task.
5. When a design decision changes, update `PLAN.md` or `CLAUDE.md` so future sessions know.

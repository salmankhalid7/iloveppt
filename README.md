# iloveppt

**iloveppt.app** — AI presentations that export to an editable PowerPoint that doesn't break.

See [PLAN.md](PLAN.md) for the product plan and phase checklist, and [CLAUDE.md](CLAUDE.md) for coding rules.

## Setup

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in Clerk keys and the Neon `DATABASE_URL`.
3. `npm run db:push` to create the tables.
4. `npm run dev` and open http://localhost:3000

## Checks

```bash
npm run typecheck && npm run lint && npm test && npm run build
```

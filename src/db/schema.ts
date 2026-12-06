import { index, integer, jsonb, numeric, pgTable, text, timestamp, uniqueIndex, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";

// Tables are added in the phase that needs them (PLAN.md §5). Still to come:
// templates, subscriptions.

export const users = pgTable("users", {
  // Clerk user ID, e.g. "user_2abc..."
  id: text("id").primaryKey(),
  email: text("email"),
  plan: text("plan").notNull().default("free"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const decks = pgTable(
  "decks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull().default("Untitled deck"),
    styleFamily: text("style_family").notNull().default("consulting"),
    // The brand applied on top of the style family (null: none). Kits are owned by the same user.
    brandKitId: uuid("brand_kit_id").references((): AnyPgColumn => brandKits.id, { onDelete: "set null" }),
    sourceDocId: uuid("source_doc_id"),
    // Always validate with DeckSchema.parse() (src/slides/schema.ts, Phase 1) on read and write.
    slides: jsonb("slides").notNull().default([]),
    /** "ready" | "generating" | "failed" */
    status: text("status").notNull().default("ready"),
    /** AI generation progress and report (src/ai/generateDeck.ts GenerationState); null for hand-made decks. */
    generation: jsonb("generation"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("decks_user_id_idx").on(t.userId, t.updatedAt)],
);

/**
 * A user's brand (PLAN.md §5 brand_kits): colours and heading font applied on
 * top of a deck's style family, and a logo kept in storage under logoKey.
 */
export const brandKits = pgTable(
  "brand_kits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** "#RRGGBB" or null to keep the family's colour. */
    primary: text("primary_color"),
    accent: text("accent_color"),
    /** A key of HEADING_FONTS, or null to keep the family's font. */
    headingFont: text("heading_font"),
    logoKey: text("logo_key"),
    logoType: text("logo_type"),
    logoWidth: integer("logo_width"),
    logoHeight: integer("logo_height"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("brand_kits_user_idx").on(t.userId)],
);

/**
 * Saved states of a deck's slides (PLAN.md §5), for version history and
 * one-click revert: the deck as generated, the state before every AI edit or
 * restore, and a checkpoint every few minutes while editing by hand.
 */
export const deckVersions = pgTable(
  "deck_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    deckId: uuid("deck_id")
      .notNull()
      .references(() => decks.id, { onDelete: "cascade" }),
    // Denormalised owner, so every query can filter by user directly.
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Validate with SlidesSchema on read. */
    slides: jsonb("slides").notNull(),
    /** "ai_generate" | "ai_edit" | "manual" | "restore" (see src/lib/versions.ts) */
    reason: text("reason").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("deck_versions_deck_created_idx").on(t.deckId, t.createdAt)],
);

/**
 * A document the user wants a deck made from. We keep the extracted text (the
 * AI and number-grounding work from it). The original file goes to R2 once
 * storage exists (Phase 3); until then r2Key stays null.
 */
export const sourceDocs = pgTable(
  "source_docs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Original file name, or "Pasted text". */
    filename: text("filename").notNull(),
    /** "pdf" | "docx" | "text" | "paste" */
    kind: text("kind").notNull(),
    text: text("text").notNull(),
    wordCount: integer("word_count").notNull(),
    r2Key: text("r2_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("source_docs_user_created_idx").on(t.userId, t.createdAt)],
);

/**
 * A PPTX or PDF file made from a deck. Filled by the export job; the file
 * itself lives in storage (R2) under storageKey.
 */
export const exportsTable = pgTable(
  "exports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    deckId: uuid("deck_id")
      .notNull()
      .references(() => decks.id, { onDelete: "cascade" }),
    // Denormalised owner, so every export query can filter by user directly.
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** "pptx" | "pdf" */
    format: text("format").notNull(),
    /** "queued" | "running" | "done" | "failed" */
    status: text("status").notNull().default("queued"),
    storageKey: text("storage_key"),
    sizeBytes: integer("size_bytes"),
    /** Safe to show the user. */
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("exports_deck_created_idx").on(t.deckId, t.createdAt), index("exports_user_idx").on(t.userId)],
);

/**
 * One row per AI call, with its real cost (PLAN.md §7). Kept even if the call
 * failed validation, so retries show up in the cost.
 */
export const usageEvents = pgTable(
  "usage_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Pipeline step, e.g. "outline", "content", "fit", "critic", "scoped_edit". */
    action: text("action").notNull(),
    /** Credits charged to the user (Phase 6). 0 for text work. */
    credits: integer("credits").notNull().default(0),
    /** Model that actually served the call (may be a fallback model). */
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    cacheReadTokens: integer("cache_read_tokens").notNull().default(0),
    cacheWriteTokens: integer("cache_write_tokens").notNull().default(0),
    costUsd: numeric("cost_usd", { precision: 12, scale: 6 }).notNull().default("0"),
    /** "ok", "invalid" (failed schema validation), "refusal", "truncated" or "error". */
    outcome: text("outcome").notNull().default("ok"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("usage_events_user_created_idx").on(t.userId, t.createdAt)],
);

export type User = typeof users.$inferSelect;
export type Deck = typeof decks.$inferSelect;
export type UsageEvent = typeof usageEvents.$inferInsert;
export type SourceDoc = typeof sourceDocs.$inferSelect;
export type ExportRow = typeof exportsTable.$inferSelect;
export type DeckVersionRow = typeof deckVersions.$inferSelect;
export type BrandKitRow = typeof brandKits.$inferSelect;

/** People waiting for the private beta (PLAN.md Phase 6). invitedAt lets them in while BETA_GATE is on. */
export const waitlist = pgTable(
  "waitlist",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Lower-cased. */
    email: text("email").notNull(),
    /** Where they signed up, e.g. "landing" or "pricing". */
    source: text("source").notNull().default("landing"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    invitedAt: timestamp("invited_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("waitlist_email_idx").on(t.email)],
);

/**
 * First-party product analytics (PLAN.md Phase 6: signups, decks created,
 * exports, conversions). No third-party tracker, no cookies; just counts.
 */
export const analyticsEvents = pgTable(
  "analytics_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    props: jsonb("props"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("analytics_events_name_created_idx").on(t.name, t.createdAt)],
);

export type WaitlistRow = typeof waitlist.$inferSelect;

import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Phase 0 tables only. Add the rest (deck_versions, source_docs, brand_kits,
// templates, exports, usage_events, subscriptions) in the phase that needs them.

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
    // FK to brand_kits / source_docs is added when those tables exist (Phases 2 and 5).
    brandKitId: uuid("brand_kit_id"),
    sourceDocId: uuid("source_doc_id"),
    // Always validate with DeckSchema.parse() (src/slides/schema.ts, Phase 1) on read and write.
    slides: jsonb("slides").notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("decks_user_id_idx").on(t.userId, t.updatedAt)],
);

export type User = typeof users.$inferSelect;
export type Deck = typeof decks.$inferSelect;

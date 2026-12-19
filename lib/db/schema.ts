import { relations, sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const money = (name: string) => numeric(name, { precision: 20, scale: 7 });

export const ownershipNonces = pgTable("ownership_nonces", {
  nonce: text("nonce").primaryKey(),
  address: text("address").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
});

export const campaigns = pgTable(
  "campaigns",
  {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  builderName: text("builder_name").notNull(),
  builderAddress: text("builder_address").notNull(),
  campaignType: text("campaign_type").notNull().default("individual"),
  category: text("category").notNull().default("travel_to_event"),
  title: text("title").notNull(),
  coverUrl: text("cover_url"),
  videoUrl: text("video_url"),
  galleryImages: jsonb("gallery_images").$type<string[]>().default([]),
  attachments: jsonb("attachments").$type<{ label: string; url: string }[]>().default([]),
  sponsorSurface: text("sponsor_surface"),
  /** Normalised slot rectangles (0 to 1) inside the surface safe area, one per spot. Null uses the automatic grid. */
  surfaceLayout: jsonb("surface_layout").$type<{ x: number; y: number; w: number; h: number }[] | null>(),
  eventName: text("event_name"),
  eventUrl: text("event_url"),
  location: text("location"),
  purpose: text("purpose").notNull(),
  budgetUsdc: money("budget_usdc").notNull(),
  missingAmountUsdc: money("missing_amount_usdc").notNull(),
  deadline: timestamp("deadline", { withTimezone: true }),
  evidenceUrl: text("evidence_url"),
  releaseCondition: text("release_condition"),
  network: text("network").notNull(),
  isExample: boolean("is_example").notNull().default(false),
  escrowMode: text("escrow_mode"),
  escrowContractId: text("escrow_contract_id"),
  status: text("status").notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "campaigns_sponsor_surface_check",
      sql`${table.sponsorSurface} is null or ${table.sponsorSurface} in ('laptop', 'suitcase', 'tshirt', 'jacket', 'banner', 'lanyard')`,
    ),
    check("campaigns_status_check", sql`${table.status} in ('active', 'cancelled')`),
    check("campaigns_escrow_mode_check", sql`${table.escrowMode} is null or ${table.escrowMode} in ('single', 'multi')`),
    check("campaigns_type_check", sql`${table.campaignType} in ('individual', 'community')`),
    check(
      "campaigns_category_check",
      sql`${table.category} in ('travel_to_event', 'education', 'equipment', 'founder_project', 'impact_project', 'community_organization', 'education_program', 'environment', 'other_individual', 'other_community')`,
    ),
  ],
);

/** Auditable record of the oracle rate used when a campaign budget was entered in local currency. One row per campaign. */
export const campaignFxSnapshots = pgTable("campaign_fx_snapshots", {
  campaignId: uuid("campaign_id")
    .primaryKey()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  currency: text("currency").notNull(),
  rate: numeric("rate", { precision: 30, scale: 14 }).notNull(),
  twap: numeric("twap", { precision: 30, scale: 14 }),
  oracleTimestamp: bigint("oracle_timestamp", { mode: "number" }).notNull(),
  contractId: text("contract_id").notNull(),
  network: text("network").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type CampaignFxSnapshot = typeof campaignFxSnapshots.$inferSelect;

export const spots = pgTable(
  "spots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    perk: text("perk").notNull(),
    covers: text("covers").notNull(),
    sponsorGets: text("sponsor_gets").notNull(),
    priceUsdc: money("price_usdc").notNull(),
    releaseCondition: text("release_condition"),
    proofType: text("proof_type"),
    status: text("status").notNull().default("available"),
    sortOrder: integer("sort_order").notNull().default(0),
    milestoneIndex: integer("milestone_index"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("spots_campaign_idx").on(table.campaignId),
    // One or more of link, photo, document, comma separated in a fixed order, for example 'link,photo'.
    check("spots_proof_type_check", sql`${table.proofType} is null or ${table.proofType} ~ '^(link|photo|document)(,(link|photo|document))*$'`),
    check(
      "spots_status_check",
      sql`${table.status} in ('available', 'pending', 'funded', 'approved', 'disbursed', 'failed', 'expired')`,
    ),
  ],
);

export const sponsorships = pgTable(
  "sponsorships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    spotId: uuid("spot_id")
      .notNull()
      .references(() => spots.id, { onDelete: "cascade" }),
    sponsorAddress: text("sponsor_address").notNull(),
    sponsorName: text("sponsor_name"),
    sponsorUrl: text("sponsor_url"),
    sponsorLogoUrl: text("sponsor_logo_url"),
    engagementId: text("engagement_id").notNull().unique(),
    escrowContractId: text("escrow_contract_id"),
    status: text("status").notNull(),
    reservedUntil: timestamp("reserved_until", { withTimezone: true }).notNull(),
    approverAddress: text("approver_address").notNull(),
    releaseSignerAddress: text("release_signer_address").notNull(),
    serviceProviderAddress: text("service_provider_address").notNull(),
    receiverAddress: text("receiver_address").notNull(),
    platformAddress: text("platform_address").notNull(),
    disputeResolverAddress: text("dispute_resolver_address").notNull(),
    escrowMode: text("escrow_mode").notNull().default("single"),
    milestoneIndex: integer("milestone_index"),
    recognitionNote: text("recognition_note"),
    evidenceUrl: text("evidence_url"),
    evidenceNote: text("evidence_note"),
    evidenceSubmittedAt: timestamp("evidence_submitted_at", { withTimezone: true }),
    disputedAt: timestamp("disputed_at", { withTimezone: true }),
    disputeReason: text("dispute_reason"),
    /** How the dispute resolver settled it: "refund" (100% back to the sponsor) or "release" (100% to the builder). */
    resolution: text("resolution"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    preparedResolution: text("prepared_resolution"),
    preparedAction: text("prepared_action"),
    preparedHash: text("prepared_hash"),
    preparedEvidenceUrl: text("prepared_evidence_url"),
    preparedEvidenceNote: text("prepared_evidence_note"),
    preparedDisputeReason: text("prepared_dispute_reason"),
    network: text("network").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("sponsorships_spot_idx").on(table.spotId),
    uniqueIndex("sponsorships_one_open_per_spot")
      .on(table.spotId)
      .where(sql`${table.status} in ('pending', 'funded', 'approved', 'disbursed')`),
    check("sponsorships_escrow_mode_check", sql`${table.escrowMode} in ('single', 'multi')`),
    check(
      "sponsorships_status_check",
      sql`${table.status} in ('pending', 'funded', 'approved', 'disbursed', 'failed', 'expired', 'cancelled', 'refunded')`,
    ),
    check("sponsorships_resolution_check", sql`${table.resolution} is null or ${table.resolution} in ('refund', 'release')`),
  ],
);

export const chainTransactions = pgTable(
  "chain_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sponsorshipId: uuid("sponsorship_id")
      .notNull()
      .references(() => sponsorships.id, { onDelete: "cascade" }),
    operation: text("operation").notNull(),
    hash: text("hash").notNull().unique(),
    status: text("status").notNull(),
    amountUsdc: money("amount_usdc"),
    assetCode: text("asset_code"),
    assetIssuer: text("asset_issuer"),
    contractId: text("contract_id"),
    sourceAccount: text("source_account"),
    explorerUrl: text("explorer_url").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("chain_transactions_sponsorship_idx").on(table.sponsorshipId),
    check("chain_transactions_operation_check", sql`${table.operation} in ('deploy', 'fund', 'evidence', 'approve', 'release', 'dispute', 'resolve')`),
    check("chain_transactions_status_check", sql`${table.status} in ('verified', 'failed')`),
  ],
);

export const profiles = pgTable(
  "profiles",
  {
    address: text("address").primaryKey(),
    role: text("role").notNull(),
    displayName: text("display_name").notNull(),
    bio: text("bio"),
    avatarUrl: text("avatar_url"),
    websiteUrl: text("website_url"),
    xHandle: text("x_handle"),
    /** Optional second photo that tells the story: the workshop, the team, the trip. */
    storyImageUrl: text("story_image_url"),
    instagramHandle: text("instagram_handle"),
    linkedinUrl: text("linkedin_url"),
    githubHandle: text("github_handle"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [check("profiles_role_check", sql`${table.role} in ('individual', 'community', 'sponsor')`)],
);

export const campaignsRelations = relations(campaigns, ({ many }) => ({
  spots: many(spots),
}));

export const spotsRelations = relations(spots, ({ one, many }) => ({
  campaign: one(campaigns, { fields: [spots.campaignId], references: [campaigns.id] }),
  sponsorships: many(sponsorships),
}));

export const sponsorshipsRelations = relations(sponsorships, ({ one, many }) => ({
  spot: one(spots, { fields: [sponsorships.spotId], references: [spots.id] }),
  transactions: many(chainTransactions),
}));

export const chainTransactionsRelations = relations(chainTransactions, ({ one }) => ({
  sponsorship: one(sponsorships, {
    fields: [chainTransactions.sponsorshipId],
    references: [sponsorships.id],
  }),
}));

export type Campaign = typeof campaigns.$inferSelect;
export type Spot = typeof spots.$inferSelect;
export type Sponsorship = typeof sponsorships.$inferSelect;
export type Profile = typeof profiles.$inferSelect;
export type ChainTransaction = typeof chainTransactions.$inferSelect;

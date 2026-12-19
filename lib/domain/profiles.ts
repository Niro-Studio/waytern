import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { profiles, type Profile } from "@/lib/db/schema";
import type { Database } from "@/lib/db/client";
import { parseBody } from "@/lib/api";

import { PROFILE_ROLES, type ProfileRole } from "@/lib/profile-roles";

export { PROFILE_ROLES };
export type { ProfileRole };

import { MAX_IMAGE_FIELD_LENGTH, isDisplayableImage, isSafeDataImage } from "@/lib/image-url";

/** The bio doubles as the personal story, so it has room for a few paragraphs. */
export const BIO_MAX = 600;

const blank = (value: unknown) => (typeof value === "string" && value.trim() === "" ? undefined : value);

const httpsUrl = (message: string) =>
  z.preprocess(
    blank,
    z
      .string()
      .trim()
      .max(500, message)
      .refine((value) => {
        try {
          return new URL(value).protocol === "https:";
        } catch {
          return false;
        }
      }, message)
      .optional(),
  );

const avatarImage = (message: string) =>
  z.preprocess(
    blank,
    z
      .string()
      .trim()
      .max(MAX_IMAGE_FIELD_LENGTH, message)
      .refine((value) => isDisplayableImage(value) && (isSafeDataImage(value) || value.length <= 500), message)
      .optional(),
  );

/** A handle typed as `@name`, `name` or pasted as a profile link. Returns the bare handle, or undefined when blank. */
export function normalizeHandle(value: unknown, hosts: readonly string[]): unknown {
  if (typeof value !== "string") return value;
  let text = value.trim();
  if (!text) return undefined;
  if (/^(https?:\/\/)?[\w.-]+\.[a-z]{2,}\//i.test(text) || /^https?:\/\//i.test(text)) {
    try {
      const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
      const host = url.hostname.replace(/^www\./, "").toLowerCase();
      if (hosts.includes(host)) text = url.pathname.split("/").filter(Boolean)[0] ?? "";
    } catch {
      return text;
    }
  }
  return text.replace(/^@/, "") || undefined;
}

const handleField = (hosts: readonly string[], pattern: RegExp, message: string) =>
  z.preprocess((value) => normalizeHandle(value, hosts), z.string().regex(pattern, message).optional());

const linkedinUrl = (message: string) =>
  z.preprocess(
    (value) => {
      if (typeof value !== "string") return value;
      const text = value.trim();
      if (!text) return undefined;
      return /^https?:\/\//i.test(text) ? text : `https://${text}`;
    },
    z
      .string()
      .max(300, message)
      .refine((value) => {
        try {
          const url = new URL(value);
          const host = url.hostname.replace(/^www\./, "").toLowerCase();
          return url.protocol === "https:" && (host === "linkedin.com" || host.endsWith(".linkedin.com"));
        } catch {
          return false;
        }
      }, message)
      .optional(),
  );

export const profileSchema = z.object({
  role: z.enum(PROFILE_ROLES, { message: "Choose a role." }),
  displayName: z.string().trim().min(2, "Enter a name of at least 2 characters.").max(60, "The name must be 60 characters or fewer."),
  bio: z.preprocess(blank, z.string().trim().max(BIO_MAX, "The bio must be 600 characters or fewer.").optional()),
  avatarUrl: avatarImage("The avatar must be an https link or a PNG, JPEG, WebP or GIF image under 500 KB."),
  websiteUrl: httpsUrl("The website must be an https URL."),
  storyImageUrl: avatarImage("The story photo must be an https link or a PNG, JPEG, WebP or GIF image under 500 KB."),
  xHandle: handleField(["x.com", "twitter.com"], /^[A-Za-z0-9_]{1,15}$/, "Enter the X handle without @, up to 15 letters, numbers or underscores."),
  instagramHandle: handleField(["instagram.com"], /^[A-Za-z0-9_.]{1,30}$/, "Enter the Instagram handle without @, up to 30 letters, numbers, dots or underscores."),
  linkedinUrl: linkedinUrl("Enter a LinkedIn profile link, for example https://linkedin.com/in/your-name."),
  githubHandle: handleField(["github.com"], /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/, "Enter the GitHub username without @."),
});

export type ProfileInput = z.infer<typeof profileSchema>;

export function parseProfile(body: unknown): ProfileInput {
  return parseBody(profileSchema, body);
}

export type ProfileView = {
  address: string;
  role: ProfileRole;
  displayName: string;
  bio: string | null;
  avatarUrl: string | null;
  websiteUrl: string | null;
  xHandle: string | null;
  storyImageUrl: string | null;
  instagramHandle: string | null;
  linkedinUrl: string | null;
  githubHandle: string | null;
};

export function toProfileView(row: Profile): ProfileView {
  return {
    address: row.address,
    role: row.role as ProfileRole,
    displayName: row.displayName,
    bio: row.bio,
    avatarUrl: row.avatarUrl,
    websiteUrl: row.websiteUrl,
    xHandle: row.xHandle,
    storyImageUrl: row.storyImageUrl ?? null,
    instagramHandle: row.instagramHandle ?? null,
    linkedinUrl: row.linkedinUrl ?? null,
    githubHandle: row.githubHandle ?? null,
  };
}

export async function getProfile(db: Database, address: string): Promise<ProfileView | null> {
  const [row] = await db.select().from(profiles).where(eq(profiles.address, address)).limit(1);
  return row ? toProfileView(row) : null;
}

export async function getProfiles(db: Database, addresses: string[]): Promise<Map<string, ProfileView>> {
  const unique = [...new Set(addresses)];
  if (unique.length === 0) return new Map();
  const rows = await db.select().from(profiles).where(inArray(profiles.address, unique));
  return new Map(rows.map((row) => [row.address, toProfileView(row)]));
}

/** Creates or updates the profile of the signed-in address. The address always comes from the session, never from the body. */
export async function upsertProfile(db: Database, address: string, input: ProfileInput, now = new Date()): Promise<ProfileView> {
  const values = {
    role: input.role,
    displayName: input.displayName,
    bio: input.bio ?? null,
    avatarUrl: input.avatarUrl ?? null,
    websiteUrl: input.websiteUrl ?? null,
    xHandle: input.xHandle ?? null,
    storyImageUrl: input.storyImageUrl ?? null,
    instagramHandle: input.instagramHandle ?? null,
    linkedinUrl: input.linkedinUrl ?? null,
    githubHandle: input.githubHandle ?? null,
    updatedAt: now,
  };
  const [row] = await db
    .insert(profiles)
    .values({ address, ...values })
    .onConflictDoUpdate({ target: profiles.address, set: values })
    .returning();
  if (!row) throw new Error("The profile was not saved.");
  return toProfileView(row);
}

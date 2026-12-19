import type { ProfileView } from "@/lib/domain/profiles";

export type SocialKey = "x" | "instagram" | "linkedin" | "github" | "website";
export type SocialLink = { key: SocialKey; label: string; href: string };

type Links = Pick<ProfileView, "websiteUrl" | "xHandle" | "instagramHandle" | "linkedinUrl" | "githubHandle">;

/** The public links of a profile, in a fixed order, as safe https URLs. Empty fields are skipped. */
export function socialLinks(profile: Links): SocialLink[] {
  const out: SocialLink[] = [];
  if (profile.xHandle) out.push({ key: "x", label: `@${profile.xHandle}`, href: `https://x.com/${encodeURIComponent(profile.xHandle)}` });
  if (profile.instagramHandle) out.push({ key: "instagram", label: `@${profile.instagramHandle}`, href: `https://instagram.com/${encodeURIComponent(profile.instagramHandle)}` });
  if (profile.linkedinUrl && /^https:\/\//i.test(profile.linkedinUrl)) {
    out.push({ key: "linkedin", label: "LinkedIn", href: profile.linkedinUrl });
  }
  if (profile.githubHandle) out.push({ key: "github", label: profile.githubHandle, href: `https://github.com/${encodeURIComponent(profile.githubHandle)}` });
  if (profile.websiteUrl && /^https:\/\//i.test(profile.websiteUrl)) {
    out.push({ key: "website", label: profile.websiteUrl.replace(/^https:\/\//, "").replace(/\/$/, ""), href: profile.websiteUrl });
  }
  return out;
}

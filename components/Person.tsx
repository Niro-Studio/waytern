import type { SocialLink } from "@/lib/profile-links";
import { initials } from "@/lib/present";

/** A round photo, or the initials when there is none. Decorative: the name always sits next to it. */
export function Avatar({ name, src, size = "" }: { name: string; src?: string | null; size?: "" | "sm" | "lg" }) {
  return <span className={`avatar${size ? ` ${size}` : ""}`}>{src ? <img src={src} alt="" /> : initials(name)}</span>;
}

/** A person as a name and photo that opens their public profile. Without a profile it is plain text. */
export function Person({
  address,
  name,
  avatarUrl,
  hasProfile,
  size = "sm",
  label,
}: {
  address: string;
  name: string;
  avatarUrl?: string | null;
  hasProfile: boolean;
  size?: "" | "sm" | "lg";
  label?: string;
}) {
  const body = (
    <>
      <Avatar name={name} src={avatarUrl} size={size} />
      <b>{name}</b>
    </>
  );
  return hasProfile ? (
    <a className="person" href={`/u/${address}`} aria-label={label ? `${label}: ${name}` : undefined}>
      {body}
    </a>
  ) : (
    <span className="person">{body}</span>
  );
}

const ICON: Record<SocialLink["key"], string> = {
  x: "M4 4l7.2 9.6L4.3 20H6l6-5.4 4 5.4h4L12.4 10 18.9 4h-1.7l-5.4 4.9L8.2 4H4Z",
  instagram: "M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Zm5 5.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm5.2-2.3h.01",
  linkedin: "M5 9v10M5 5.2v.01M10 19V9m0 4c0-2.2 1.6-4 3.8-4S18 10.6 18 13v6",
  github: "M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21",
  website: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-9 9h18M12 3c2.5 2.4 3.8 5.4 3.8 9s-1.3 6.6-3.8 9c-2.5-2.4-3.8-5.4-3.8-9S9.5 5.4 12 3Z",
};

/** Clean pills for a profile's public links. Every link opens in a new tab. */
export function SocialPills({ links, hint }: { links: SocialLink[]; hint?: string }) {
  if (links.length === 0) return null;
  return (
    <ul className="pills-social" aria-label={hint}>
      {links.map((link) => (
        <li key={link.key}>
          <a href={link.href} target="_blank" rel="noopener noreferrer" title={hint}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={ICON[link.key]} />
            </svg>
            <span>{link.label}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

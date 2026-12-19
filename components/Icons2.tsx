import type { Category, CampaignType, ProofType } from "@/lib/categories";

type P = { size?: number; className?: string };
const base = (size = 24) => ({ width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const });

export const PlaneI = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M2.5 13.5 21 4l-5 16-4.2-6.3L2.5 13.5Z" /><path d="m11.8 13.7 4.6-5" /></svg>
);
export const CapI = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="m2 9 10-5 10 5-10 5L2 9Z" /><path d="M6 11.5V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.5" /><path d="M22 9v5" /></svg>
);
export const ToolI = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><rect x="3" y="5" width="18" height="12" rx="2" /><path d="M8 21h8M12 17v4" /></svg>
);
export const RocketI = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M12 3c3.5 1.5 5.5 5 5 9l-2.5 2.5h-5L7 12c-.5-4 1.5-7.5 5-9Z" /><circle cx="12" cy="9.5" r="1.4" /><path d="M9.5 14.5 7 18l3-.5M14.5 14.5 17 18l-3-.5" /></svg>
);
export const HeartHandI = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M12 19.500s-7-4.3-7-9.200A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.300c0 4.9-7 9.2-7 9.200Z" /></svg>
);
export const GroupI = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><circle cx="12" cy="8" r="3" /><circle cx="5.5" cy="10" r="2.2" /><circle cx="18.5" cy="10" r="2.2" /><path d="M6.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5M1.5 18c0-2 1.5-3.5 3.5-3.800M22.5 18c0-2-1.5-3.5-3.5-3.8" /></svg>
);
export const BookI = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M4 5.500A2.5 2.5 0 0 1 6.5 3H20v15H6.500A2.5 2.5 0 0 0 4 20.500v-15Z" /><path d="M4 20.500A2.5 2.5 0 0 0 6.5 23H20v-5" /></svg>
);
export const LeafI = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15" /><path d="M5 19c2-5 5-8 9-10" /></svg>
);
export const PersonI = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><circle cx="12" cy="8" r="3.5" /><path d="M5 20c0-4 3-6.5 7-6.500s7 2.5 7 6.5" /></svg>
);
export const LinkI = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.700l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.700l1-1" /></svg>
);
export const PhotoI = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="10.5" r="1.5" /><path d="m21 16-5-5-8 8" /></svg>
);
export const DocI = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M7 3h7l5 5v13H7V3Z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></svg>
);
export const WalletI = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M4 7a2 2 0 0 1 2-2h12v4" /><rect x="3" y="7" width="18" height="13" rx="2" /><circle cx="16.5" cy="13.5" r="1.2" /></svg>
);
export const LockI = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.500V8a4 4 0 0 1 8 0v2.5" /><circle cx="12" cy="15.5" r="1.2" /></svg>
);
export const CheckCircleI = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.7 2.700L16 9.5" /></svg>
);
export const CalendarI = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4M16 3v4M3 10h18" /></svg>
);
export const PinI = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z" /><circle cx="12" cy="10" r="2.5" /></svg>
);
export const ShieldI = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></svg>
);
export const SparkI = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18" /><circle cx="12" cy="12" r="1.6" /></svg>
);

export const GlobeI = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></svg>
);

export function CategoryIcon({ category, ...p }: P & { category: Category }) {
  switch (category) {
    case "travel_to_event": return <PlaneI {...p} />;
    case "education": return <CapI {...p} />;
    case "equipment": return <ToolI {...p} />;
    case "founder_project": return <RocketI {...p} />;
    case "impact_project": return <HeartHandI {...p} />;
    case "community_organization": return <GroupI {...p} />;
    case "education_program": return <BookI {...p} />;
    case "environment": return <LeafI {...p} />;
    case "other_individual":
    case "other_community": return <SparkI {...p} />;
  }
}

export function TypeIcon({ type, ...p }: P & { type: CampaignType }) {
  return type === "community" ? <GroupI {...p} /> : <PersonI {...p} />;
}

export function ProofIcon({ proof, ...p }: P & { proof: ProofType }) {
  return proof === "photo" ? <PhotoI {...p} /> : proof === "document" ? <DocI {...p} /> : <LinkI {...p} />;
}

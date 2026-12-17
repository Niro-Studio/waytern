import type { SponsorSurface } from "@/lib/sponsor-surface";

/** Where stickers go on each silhouette, as percentages of the 600 by 400 canvas. */
export const PATCH_AREA: Record<SponsorSurface, { x: number; y: number; w: number; h: number }> = {
  laptop: { x: 14, y: 14, w: 72, h: 66 },
  suitcase: { x: 31, y: 31, w: 38, h: 54 },
  tshirt: { x: 34, y: 38, w: 32, h: 46 },
  jacket: { x: 34, y: 44, w: 32, h: 40 },
  banner: { x: 12, y: 24, w: 76, h: 62 },
  lanyard: { x: 36, y: 50, w: 28, h: 38 },
};

/** Thickness in CSS pixels, used to extrude the flat silhouettes into slabs. */
export const DEPTH: Record<SponsorSurface, number> = { laptop: 26, suitcase: 72, tshirt: 20, jacket: 30, banner: 18, lanyard: 9 };

const LINE = "#C9CDDB";
const FILL = "#E8EAF0";

/** Flat, front or top view silhouettes drawn with simple geometry. No perspective. */
export function SurfaceArt({ surface }: { surface: SponsorSurface }) {
  return (
    <svg className="ss-art" viewBox="0 0 600 400" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
      {surface === "laptop" ? (
        <>
          <rect x="60" y="30" width="480" height="320" rx="26" fill={FILL} stroke={LINE} strokeWidth="3" />
          <rect x="60" y="334" width="480" height="22" rx="8" fill="#D3D7E4" stroke={LINE} strokeWidth="3" />
          <rect x="260" y="338" width="80" height="8" rx="4" fill="#BFC4D4" />
        </>
      ) : null}
      {surface === "suitcase" ? (
        <>
          <path d="M245 92 V52 Q245 38 259 38 H341 Q355 38 355 52 V92" fill="none" stroke="#9AA0B8" strokeWidth="14" strokeLinecap="round" />
          <rect x="160" y="88" width="280" height="262" rx="34" fill={FILL} stroke={LINE} strokeWidth="3" />
          {[210, 250, 350, 390].map((x) => <line key={x} x1={x} y1="108" x2={x} y2="330" stroke={LINE} strokeWidth="3" strokeLinecap="round" />)}
          <rect x="196" y="350" width="26" height="16" rx="6" fill="#9AA0B8" />
          <rect x="378" y="350" width="26" height="16" rx="6" fill="#9AA0B8" />
        </>
      ) : null}
      {surface === "tshirt" ? (
        <path d="M210 40 L150 70 L80 130 L125 175 L160 150 L160 360 L440 360 L440 150 L475 175 L520 130 L450 70 L390 40 Q300 92 210 40 Z" fill={FILL} stroke={LINE} strokeWidth="3" strokeLinejoin="round" />
      ) : null}
      {surface === "jacket" ? (
        <>
          <path d="M215 32 L140 60 L68 150 L84 335 L132 340 L150 195 L150 368 L450 368 L450 195 L468 340 L516 335 L532 150 L460 60 L385 32 Q300 78 215 32 Z" fill={FILL} stroke={LINE} strokeWidth="3" strokeLinejoin="round" />
          <line x1="300" y1="62" x2="300" y2="368" stroke="#9AA0B8" strokeWidth="4" strokeDasharray="6 5" />
          <rect x="172" y="300" width="80" height="10" rx="5" fill={LINE} />
          <rect x="348" y="300" width="80" height="10" rx="5" fill={LINE} />
        </>
      ) : null}
      {surface === "banner" ? (
        <>
          <rect x="40" y="30" width="520" height="330" rx="18" fill="#F4F5F9" stroke={LINE} strokeWidth="3" />
          <rect x="58" y="48" width="484" height="294" rx="10" fill="#fff" stroke={LINE} strokeWidth="2" />
          <rect x="190" y="360" width="20" height="30" fill="#9AA0B8" />
          <rect x="390" y="360" width="20" height="30" fill="#9AA0B8" />
          <rect x="160" y="386" width="80" height="8" rx="4" fill="#9AA0B8" />
          <rect x="360" y="386" width="80" height="8" rx="4" fill="#9AA0B8" />
        </>
      ) : null}
      {surface === "lanyard" ? (
        <>
          <path d="M210 0 L300 150" stroke="#303880" strokeWidth="26" strokeLinecap="butt" />
          <path d="M390 0 L300 150" stroke="#303880" strokeWidth="26" strokeLinecap="butt" />
          <rect x="285" y="140" width="30" height="26" rx="6" fill="#9AA0B8" />
          <rect x="190" y="166" width="220" height="228" rx="22" fill={FILL} stroke={LINE} strokeWidth="3" />
          <rect x="270" y="178" width="60" height="10" rx="5" fill="#BFC4D4" />
        </>
      ) : null}
    </svg>
  );
}

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OnChainBadges } from "@/components/OnChainBadges";
import { APP } from "@/lib/i18n-app";
import type { RegistryReputation } from "@/lib/stellar/waytern-registry";

const EXPLORER = "https://stellar.expert/explorer/public/contract/CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75";

const live = (over: Partial<RegistryReputation>): RegistryReputation => ({
  configured: true,
  available: true,
  contractId: "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
  explorerUrl: EXPLORER,
  creator: { completedMilestones: 3, disputedMilestones: 0, totalUsdc: "300" },
  sponsor: { sponsoredMilestones: 1, disputedMilestones: 0, totalUsdc: "50", refundedUsdc: "0" },
  badges: ["verified_creator", "zero_disputes", "proven_track_record", "verified_sponsor"],
  ...over,
});
const html = (data: RegistryReputation | null, lang: "en" | "es" = "en") => renderToStaticMarkup(createElement(OnChainBadges, { data, t: APP[lang].onchain }));

describe("OnChainBadges", () => {
  it("renders nothing when the registry is not configured, unreachable or missing", () => {
    expect(html(null)).toBe("");
    expect(html(live({ configured: false, available: false }))).toBe("");
    expect(html(live({ available: false }))).toBe("");
  });

  it("shows earned badges as Stellar Expert links with the exact on-chain counts", () => {
    const out = html(live({}));
    expect(out).toContain("Verified Creator");
    expect(out).toContain("Proven Track Record");
    expect(out).toContain("Verified Sponsor");
    expect(out).toContain("3 milestones proven");
    expect(out).toContain("$300 USDC verified");
    expect(out).toContain("1 spot sponsored");
    expect(out).toContain("$50 USDC verified");
    expect(out).toContain("0 disputes in 3 milestones proven");
    expect(out).toContain(`href="${EXPLORER}"`);
    expect(out).toContain('target="_blank"');
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out).toContain('class="oc-badge"');
    expect(out).toMatch(/<a class="oc-badge"[^>]*href="https:\/\/stellar\.expert\/explorer\/public\/contract\//);
    expect(out).not.toContain("oc-link");
    expect(out).not.toContain(">waytern-registry on Stellar Expert<");
    expect(out).not.toContain("1 spots sponsored");
    expect(out).not.toContain("Community Backer");
  });

  it("uses singular tooltip copy when a count or amount is 1", () => {
    const out = html(live({
      creator: { completedMilestones: 1, disputedMilestones: 0, totalUsdc: "1" },
      sponsor: { sponsoredMilestones: 1, disputedMilestones: 0, totalUsdc: "1", refundedUsdc: "0" },
      badges: ["verified_creator", "zero_disputes", "verified_sponsor"],
    }));
    expect(out).toContain("1 milestone proven");
    expect(out).toContain("1 spot sponsored");
    expect(out).toContain("$1 USDC verified");
    expect(out).toContain("0 disputes in 1 milestone proven");
    expect(out).not.toContain("1 milestones proven");
    expect(out).not.toContain("1 spots sponsored");
  });

  it("shows only the compact chip when the contract is live and the address has no receipts", () => {
    const out = html(live({ badges: [], creator: null, sponsor: null }));
    expect(out).toContain("On-chain reputation active");
    expect(out).toContain(`href="${EXPLORER}"`);
    expect(out).toContain('class="oc-chip"');
    expect(out).not.toContain("oc-badge");
    expect(out).not.toContain(">waytern-registry on Stellar Expert<");
  });

  it("speaks Spanish", () => {
    const out = html(live({}), "es");
    expect(out).toContain("Creador verificado");
    expect(out).toContain("3 hitos comprobados");
    expect(out).toContain("$300 USDC verificados");
    expect(out).toContain("1 espacio patrocinado");
    expect(out).not.toContain("1 espacios patrocinados");
    expect(out).not.toContain(">waytern-registry en Stellar Expert<");
    expect(out).not.toContain("\u2014");
  });

  it("uses Spanish singular tooltip copy when a count or amount is 1", () => {
    const out = html(live({
      creator: { completedMilestones: 1, disputedMilestones: 0, totalUsdc: "1" },
      sponsor: { sponsoredMilestones: 1, disputedMilestones: 0, totalUsdc: "1", refundedUsdc: "0" },
      badges: ["verified_creator", "zero_disputes", "verified_sponsor"],
    }), "es");
    expect(out).toContain("1 hito comprobado");
    expect(out).toContain("1 espacio patrocinado");
    expect(out).toContain("$1 USDC verificado");
    expect(out).toContain("0 disputas en 1 hito comprobado");
    expect(out).not.toContain("1 hitos comprobados");
    expect(out).not.toContain("1 espacios patrocinados");
    expect(out).not.toContain("$1 USDC verificados");
  });
});

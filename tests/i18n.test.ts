import { describe, expect, it } from "vitest";
import { DICT, langFromAcceptLanguage } from "@/lib/i18n";
import { buildLandingCampaigns, LANDING_EXAMPLES } from "@/lib/landing-examples";

const keys = (value: unknown, prefix = ""): string[] =>
  Array.isArray(value)
    ? [`${prefix}[${value.length}]`, ...value.flatMap((item, i) => keys(item, `${prefix}[${i}]`))]
    : value && typeof value === "object"
      ? Object.entries(value).flatMap(([k, v]) => keys(v, `${prefix}.${k}`))
      : [prefix];

describe("landing i18n", () => {
  it("detects the browser language, defaulting to English", () => {
    expect(langFromAcceptLanguage("es-AR,es;q=0.9,en;q=0.8")).toBe("es");
    expect(langFromAcceptLanguage("en-US,en;q=0.9,es;q=0.5")).toBe("en");
    expect(langFromAcceptLanguage("fr-FR,fr;q=0.9")).toBe("en");
    expect(langFromAcceptLanguage(null)).toBe("en");
  });

  it("has the same shape in EN and ES, with no em dashes or Cartago", () => {
    const shape = (lang: "en" | "es") => keys({ ...DICT[lang], examples: undefined, hero: { ...DICT[lang].hero, words: undefined } });
    expect(shape("es")).toEqual(shape("en"));
    expect(Object.keys(DICT.es.examples).sort()).toEqual(LANDING_EXAMPLES.map((e) => e.id).sort());
    for (const lang of ["en", "es"] as const) {
      const text = JSON.stringify(DICT[lang]);
      expect(text).not.toContain("\u2014");
      expect(text).not.toMatch(/cartago/i);
    }
  });

  it("localizes the example cards in Spanish", () => {
    const es = buildLandingCampaigns([], "es");
    expect(es[0]?.title).toBe("Viaje a un hackathon en Lisboa");
    expect(es[0]?.milestones.map((m) => m.name)).toEqual(["Vuelo", "Alojamiento", "Entrada"]);
    expect(buildLandingCampaigns([], "en")[0]?.title).toBe("Travel to a hackathon in Lisbon");
  });
});

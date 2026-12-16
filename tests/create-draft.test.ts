import { describe, expect, it } from "vitest";
import { firstIssue, locatePublishError, type CampaignDraft } from "@/lib/create-draft";

const now = Date.parse("2026-06-01T00:00:00.000Z");

function draft(patch: Partial<CampaignDraft> = {}): CampaignDraft {
  return {
    builderName: "Ada Lovelace",
    eventName: "Cartago hackathon",
    eventUrl: "https://example.com/event",
    location: "Cartago",
    purpose: "A builder needs the flight and a room for this event.",
    deadline: "2027-06-01T00:00:00.000Z",
    budgetUsdc: "800",
    evidenceUrl: "https://example.com/acceptance",
    releaseCondition: "Release after the acceptance link is approved.",
    spots: [
      {
        name: "Flight",
        priceUsdc: "100",
        covers: "Round-trip flight",
        sponsorGets: "Your logo on the campaign page with a link to your site",
      },
    ],
    ...patch,
  };
}

describe("create campaign steps", () => {
  it("blocks Next on an invalid event URL and names the field", () => {
    const issue = firstIssue(draft({ eventUrl: "not-a-url" }), 1, now);
    expect(issue).toEqual({
      step: 1,
      field: "eventUrl",
      message: "Event URL must be an http(s) URL.",
    });
  });

  it("lets a valid trip step advance", () => {
    expect(firstIssue(draft(), 1, now)).toBeNull();
  });

  it("rejects a deadline in the past or more than a year ahead", () => {
    expect(firstIssue(draft({ deadline: "2026-05-31T00:00:00.000Z" }), 1, now)).toEqual({
      step: 1,
      field: "deadline",
      message: "The deadline must be in the future.",
    });
    expect(firstIssue(draft({ deadline: "2027-06-01T00:00:00.001Z" }), 1, now)).toEqual({
      step: 1,
      field: "deadline",
      message: "The deadline must be within 1 year.",
    });
  });

  it("does not reject recognition wording on a spot", () => {
    expect(firstIssue(draft(), 3, now)).toBeNull();
  });

  it("sends a publish failure for the event URL back to step 1", () => {
    expect(locatePublishError("Event URL must be an http(s) URL.")).toEqual({ step: 1, field: "eventUrl" });
    expect(locatePublishError("Eligibility evidence URL must be an http(s) URL.")).toEqual({
      step: 3,
      field: "evidenceUrl",
    });
  });

  it("blocks Continue on a bad budget or spot price before publish", () => {
    const spot = draft().spots[0]!;
    expect(firstIssue(draft({ budgetUsdc: "0" }), 2, now)).toMatchObject({ step: 2, field: "budgetUsdc", message: "Budget must be greater than 0 USDC." });
    expect(firstIssue(draft({ budgetUsdc: "-10" }), 2, now)?.field).toBe("budgetUsdc");
    expect(firstIssue(draft({ budgetUsdc: "abc" }), 2, now)).toMatchObject({ step: 2, field: "budgetUsdc", message: "Enter a budget in USDC." });
    expect(firstIssue(draft({ budgetUsdc: "1e3" }), 2, now)?.message).toBe("Enter a budget in USDC.");
    expect(firstIssue(draft({ budgetUsdc: "50" }), 2, now)?.message).toMatch(/at least the sum of the spot prices/);
    expect(firstIssue(draft({ budgetUsdc: "1000000.01" }), 2, now)?.message).toMatch(/capped at 1,000,000/);
    expect(firstIssue(draft({ budgetUsdc: "1.234" }), 2, now)).toMatchObject({ step: 2, field: "budgetUsdc", message: "Use at most 2 decimals." });
    expect(firstIssue(draft({ spots: [{ ...spot, priceUsdc: "1.234" }] }), 2, now)).toMatchObject({
      step: 2,
      field: "spot-0-price",
      message: "Use at most 2 decimals.",
    });
    expect(firstIssue(draft({ spots: [{ ...spot, priceUsdc: "1e3" }] }), 2, now)).toMatchObject({
      step: 2,
      field: "spot-0-price",
      message: "Enter a spot price in USDC.",
    });
    expect(firstIssue(draft({ spots: [{ ...spot, priceUsdc: "abc" }, { ...spot, priceUsdc: "100" }] }), 2, now)?.field).toBe("spot-0-price");
    expect(firstIssue(draft({ spots: [{ ...spot, priceUsdc: "100" }, { ...spot, priceUsdc: "-10" }] }), 2, now)?.field).toBe("spot-1-price");
    expect(firstIssue(draft({ budgetUsdc: "100.50", spots: [{ ...spot, priceUsdc: "100.50" }] }), 2, now)).toBeNull();
  });

  it("maps a bad price from the server onto the price field, not the event URL", () => {
    expect(locatePublishError("Enter a USDC amount such as 100 or 100.5.")).toEqual({ step: 2, field: "spot-0-price" });
    expect(locatePublishError("Use at most 2 decimals.", "spot-1-price")).toEqual({ step: 2, field: "spot-1-price" });
    expect(locatePublishError("Use at most 2 decimals.", "budgetUsdc")).toEqual({ step: 2, field: "budgetUsdc" });
    expect(locatePublishError("The trip budget must be at least the sum of the spot prices. The budget is the whole trip; the spots are the amount still missing.")).toEqual({
      step: 2,
      field: "budgetUsdc",
    });
  });
});

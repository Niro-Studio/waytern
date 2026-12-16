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
});

import { config as loadEnv } from "dotenv";
import { getNetworkName } from "@/lib/config";
import { createDatabase } from "@/lib/db/client";
import { createCampaign, findCampaignBySlug } from "@/lib/domain/campaigns";

loadEnv();

const EXAMPLE_SLUG = "example-cartago-hackathon";
const EXAMPLE_BUILDER = "GBT7JDNVWM7OZYYWGYMBT2ZVZXU5ICX23ILRDJBPZVGO35Y5NXJN2DFX";

async function main() {
  if (getNetworkName() !== "testnet") {
    console.error("The example seed is testnet data. Set STELLAR_NETWORK=testnet before seeding.");
    process.exit(1);
  }
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set.");
    process.exit(1);
  }
  const { db, sql } = createDatabase(url, 1);
  const existing = await findCampaignBySlug(db, EXAMPLE_SLUG);
  if (existing) {
    console.log(`Example campaign already exists at /c/${EXAMPLE_SLUG}`);
    await sql.end();
    return;
  }

  await createCampaign(
    db,
    {
      builderName: "Example builder",
      builderAddress: EXAMPLE_BUILDER,
      eventName: "Example hackathon in Cartago",
      eventUrl: "https://example.com/waytern-demo-event",
      location: "Cartago, Costa Rica",
      purpose:
        "Example campaign for the Waytern demo. A fictional builder was accepted to a hackathon and is missing 300 USDC. This is not a real traveler and not a measured fundraising total.",
      budgetUsdc: "800",
      deadline: "2026-12-31T23:59:00.000Z",
      evidenceUrl: "https://example.com/waytern-demo-acceptance",
      releaseCondition: "The sponsor releases the USDC after reviewing the event-acceptance link, before the trip.",
      spots: [
        { name: "Flight", covers: "Round-trip flight SJO → MAD", sponsorGets: "Your logo on the campaign page with a link to your site", priceUsdc: "100" },
        { name: "Lodging", covers: "4 nights near the venue", sponsorGets: "Thank-you post after the trip", priceUsdc: "100" },
        { name: "Ticket", covers: "Event pass", sponsorGets: "Your name listed with the other sponsors", priceUsdc: "100" },
      ],
    },
    { network: "testnet", isExample: true, slug: EXAMPLE_SLUG },
  );
  console.log(`Seeded example campaign /c/${EXAMPLE_SLUG}`);
  console.log("The example builder address has no secret in this repository.");
  await sql.end();
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

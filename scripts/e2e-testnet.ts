import { config as loadEnv } from "dotenv";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { Keypair } from "@stellar/stellar-sdk";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { getAppConfig, getNetworkName } from "@/lib/config";
import { createDatabase } from "@/lib/db/client";
import { createCampaign } from "@/lib/domain/campaigns";
import { prepareEscrowAction, submitSignedAction } from "@/lib/domain/escrow-flow";
import { livePrepareDeps, liveSubmitDeps } from "@/lib/domain/live";
import { cancelSignature, reserveSpot } from "@/lib/domain/reserve";
import { AppError } from "@/lib/errors";
import { inspectAccount } from "@/lib/stellar/accounts";
import { horizonServer } from "@/lib/stellar/chain";
import { signWithKeypair } from "@/lib/stellar/xdr";
import { ensureUsdcTrustline, fundWithFriendbot, tryBuyUsdc } from "@/lib/stellar/testnet-funding";
import { formatUsdc, toStroops } from "@/lib/money";

loadEnv();

const walletFile = ".e2e-wallets.local.json";

function fail(message: string, code = 1): never {
  console.error(message);
  process.exit(code);
}

function keypairFrom(secret: string | undefined, saved: string | undefined): Keypair {
  if (secret?.trim()) return Keypair.fromSecret(secret.trim());
  if (saved) return Keypair.fromSecret(saved);
  return Keypair.random();
}

async function main() {
  if (getNetworkName() === "mainnet") {
    fail("Refusing to run. pnpm e2e:testnet never touches mainnet. Unset STELLAR_NETWORK or set it to testnet.");
  }
  if (!process.env.TRUSTLESS_WORK_API_KEY?.trim()) {
    fail(`TRUSTLESS_WORK_API_KEY is not set.

The campaign, reservation, and database tests do not need this key.
The on-chain cycle does. Waytern sends the key only to Trustless Work, and only to build unsigned transactions.
This process does not sign for the sponsor or the builder, and it does not hold funds.

Set TRUSTLESS_WORK_API_KEY in .env (see .env.example) and run:

  pnpm e2e:testnet

Use a testnet key. With STELLAR_NETWORK=testnet it authenticates to the testnet Trustless Work host from lib/config.ts.
Do not commit the key.`);
  }
  if (!process.env.DATABASE_URL?.trim()) {
    fail("DATABASE_URL is not set. Point it at Postgres, run pnpm db:migrate, then rerun pnpm e2e:testnet.");
  }

  const saved = existsSync(walletFile)
    ? (JSON.parse(readFileSync(walletFile, "utf8")) as { builderSecret?: string; sponsorSecret?: string })
    : {};
  const builder = keypairFrom(process.env.E2E_BUILDER_SECRET, saved.builderSecret);
  const sponsor = keypairFrom(process.env.E2E_SPONSOR_SECRET, saved.sponsorSecret);
  const config = getAppConfig();
  if (!config.platformAddress) {
    const platform = Keypair.random();
    process.env.PLATFORM_ADDRESS = platform.publicKey();
    console.log(`Platform public key for this run: ${platform.publicKey()}`);
    console.log("Its secret was not saved. Dispute resolution is not part of this run.");
  }

  const network = getAppConfig().network;
  const platformAddress = process.env.PLATFORM_ADDRESS;
  if (!platformAddress) fail("PLATFORM_ADDRESS is not set.");
  const horizon = horizonServer(network);
  const spotUsdc = process.env.E2E_SPOT_USDC?.trim() || "1";
  console.log(`Network: ${network.name}`);
  console.log(`Builder: ${builder.publicKey()}`);
  console.log(`Sponsor: ${sponsor.publicKey()}`);
  console.log(`Platform: ${platformAddress}`);

  console.log("Funding accounts with Friendbot…");
  await fundWithFriendbot(horizon, builder.publicKey(), network);
  await fundWithFriendbot(horizon, sponsor.publicKey(), network);
  await fundWithFriendbot(horizon, platformAddress, network);
  await ensureUsdcTrustline(horizon, builder, network);
  await ensureUsdcTrustline(horizon, sponsor, network);

  const usdc = { code: network.usdcCode, issuer: network.usdcIssuer };
  let sponsorBalance = await inspectAccount(horizon, sponsor.publicKey(), usdc);
  if (sponsorBalance.balanceStroops < toStroops(spotUsdc)) {
    console.log(`Buying ${spotUsdc} test USDC from the testnet DEX…`);
    let bought = false;
    try {
      bought = await tryBuyUsdc(horizon, sponsor, network, spotUsdc);
    } catch (error) {
      console.error(error instanceof Error ? error.message : error);
      bought = false;
    }
    if (!bought) {
      writeFileSync(
        walletFile,
        JSON.stringify({ builderSecret: builder.secret(), sponsorSecret: sponsor.secret() }, null, 2),
        { mode: 0o600 },
      );
      chmodSync(walletFile, 0o600);
      fail(`Test USDC could not be obtained from the testnet DEX.

The sponsor trustline is open. The public keys are printed above.
1. Open https://faucet.circle.com/
2. Choose Stellar Testnet and request USDC for the sponsor public key.
3. Run pnpm e2e:testnet again. The same keys were saved in ${walletFile}.
That file is gitignored. Do not commit it or paste the secrets anywhere.

Circle does not publish a programmatic mint for this faucet.`, 2);
    }
    sponsorBalance = await inspectAccount(horizon, sponsor.publicKey(), usdc);
  }
  const builderBefore = await inspectAccount(horizon, builder.publicKey(), usdc);
  console.log(`Sponsor USDC before: ${formatUsdc(sponsorBalance.balanceStroops)}`);
  console.log(`Builder USDC before: ${formatUsdc(builderBefore.balanceStroops)}`);

  const { db, sql } = createDatabase(process.env.DATABASE_URL, 1);
  await migrate(db, { migrationsFolder: "./drizzle" });
  const created = await createCampaign(
    db,
    {
      builderName: "E2E builder",
      builderAddress: builder.publicKey(),
      eventName: "E2E testnet cycle",
      eventUrl: "https://example.com/waytern-e2e-event",
      location: "Testnet",
      purpose: "Automated testnet cycle for Waytern. Not a real traveler and not a fundraising result.",
      budgetUsdc: "10",
      deadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      evidenceUrl: "https://example.com/waytern-e2e-acceptance",
      releaseCondition: "Release the test USDC after the acceptance link is approved.",
      spots: [
        { name: "Cycle", covers: "Testnet cycle", sponsorGets: "E2E perk", priceUsdc: spotUsdc },
        { name: "Cancel", covers: "Cancelled before funding", sponsorGets: "Name on the test page", priceUsdc: spotUsdc },
      ],
    },
    { network: "testnet", isExample: true },
  );
  const cycle = created.spots[0];
  const cancelSpot = created.spots[1];
  if (!cycle || !cancelSpot) fail("The e2e campaign did not create two spots.");

  const probe = { escrowUsdcBalance: async () => 0n };
  const cancelledReservation = await reserveSpot(db, { spotId: cancelSpot.id, sponsorAddress: sponsor.publicKey() }, probe);
  await prepareEscrowAction(
    db,
    { sponsorshipId: cancelledReservation.sponsorship.id, action: "deploy", signer: sponsor.publicKey() },
    livePrepareDeps(),
  );
  const cancelled = await cancelSignature(db, {
    sponsorshipId: cancelledReservation.sponsorship.id,
    signer: sponsor.publicKey(),
    step: "deploy",
  });
  if (cancelled.spotStatus !== "available" || cancelled.sponsorshipStatus !== "cancelled") {
    fail(`Cancelled signature left the spot in ${cancelled.spotStatus}/${cancelled.sponsorshipStatus}.`);
  }
  console.log("Cancelled deploy signature: spot returned to available and was not funded.");

  const reserved = await reserveSpot(db, { spotId: cycle.id, sponsorAddress: sponsor.publicKey() }, probe);
  const steps = [
    { action: "deploy" as const, signer: sponsor },
    { action: "fund" as const, signer: sponsor },
    { action: "evidence" as const, signer: builder, evidenceUrl: "https://example.com/waytern-e2e-acceptance" },
    { action: "approve" as const, signer: sponsor },
    { action: "release" as const, signer: sponsor },
  ];

  try {
    await prepareEscrowAction(
      db,
      { sponsorshipId: reserved.sponsorship.id, action: "approve", signer: builder.publicKey() },
      livePrepareDeps(),
    );
    fail("The builder was allowed to approve. That role belongs to the sponsor.");
  } catch (error) {
    if (!(error instanceof AppError) || error.code !== "WRONG_ROLE") throw error;
    console.log("Wrong role: builder cannot approve.");
  }

  for (const step of steps) {
    const prepared = await prepareEscrowAction(
      db,
      {
        sponsorshipId: reserved.sponsorship.id,
        action: step.action,
        signer: step.signer.publicKey(),
        evidenceUrl: "evidenceUrl" in step ? step.evidenceUrl : undefined,
      },
      livePrepareDeps(),
    );
    const signedXdr = signWithKeypair(prepared.unsignedXdr, step.signer, network.passphrase);
    const submitted = await submitSignedAction(
      db,
      {
        sponsorshipId: reserved.sponsorship.id,
        action: step.action,
        signer: step.signer.publicKey(),
        signedXdr,
      },
      liveSubmitDeps(),
    );
    console.log(`${step.action}: ${submitted.hash}`);
    console.log(`  ${submitted.explorerUrl}`);
    if (submitted.sponsorship.escrowContractId) {
      console.log(`  escrow ${submitted.sponsorship.escrowContractId}`);
      console.log(`  ${network.explorerUrl}/contract/${submitted.sponsorship.escrowContractId}`);
    }
  }

  try {
    await prepareEscrowAction(
      db,
      { sponsorshipId: reserved.sponsorship.id, action: "release", signer: sponsor.publicKey() },
      livePrepareDeps(),
    );
    fail("A second release was prepared. Double release must be rejected.");
  } catch (error) {
    if (!(error instanceof AppError) || error.code !== "INVALID_STATE") throw error;
    console.log("Second release rejected.");
  }

  const sponsorAfter = await inspectAccount(horizon, sponsor.publicKey(), usdc);
  const builderAfter = await inspectAccount(horizon, builder.publicKey(), usdc);
  console.log(`Sponsor USDC after: ${formatUsdc(sponsorAfter.balanceStroops)}`);
  console.log(`Builder USDC after: ${formatUsdc(builderAfter.balanceStroops)}`);
  console.log(`Campaign: /c/${created.campaign.slug}`);
  console.log("Spot status: disbursed");
  if (builderAfter.balanceStroops <= builderBefore.balanceStroops) {
    fail("The builder USDC balance did not increase.");
  }
  if (sponsorAfter.balanceStroops >= sponsorBalance.balanceStroops) {
    fail("The sponsor USDC balance did not decrease.");
  }
  await sql.end();
}

main().catch((error: unknown) => {
  if (error instanceof AppError) {
    console.error(`${error.code}: ${error.message}`);
  } else if (error instanceof Error) {
    console.error(error.message);
  } else {
    console.error(error);
  }
  process.exit(1);
});

import {
  Asset,
  BASE_FEE,
  Horizon,
  Keypair,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import type { NetworkConfig } from "@/lib/config";
import { AppError } from "@/lib/errors";
import { formatUsdc, toStroops } from "@/lib/money";

export async function fundWithFriendbot(
  horizon: Horizon.Server,
  publicKey: string,
  network: NetworkConfig,
): Promise<void> {
  if (!network.friendbotUrl) {
    throw new AppError("FRIENDBOT_UNAVAILABLE", "Friendbot is not configured for this network.", 400);
  }
  const response = await fetch(`${network.friendbotUrl}?addr=${encodeURIComponent(publicKey)}`);
  if (response.ok) return;
  try {
    await horizon.loadAccount(publicKey);
  } catch (error) {
    throw new AppError(
      "FRIENDBOT_FAILED",
      `Friendbot could not fund ${publicKey} (HTTP ${response.status}). ${errorText(error)}`,
      502,
    );
  }
}

export async function ensureUsdcTrustline(
  horizon: Horizon.Server,
  keypair: Keypair,
  network: NetworkConfig,
): Promise<void> {
  const asset = new Asset(network.usdcCode, network.usdcIssuer);
  const account = await horizon.loadAccount(keypair.publicKey());
  const exists = account.balances.some(
    (line) =>
      line.asset_type !== "native" &&
      line.asset_type !== "liquidity_pool_shares" &&
      line.asset_code === asset.code &&
      line.asset_issuer === asset.issuer,
  );
  if (exists) return;
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: network.passphrase })
    .addOperation(Operation.changeTrust({ asset }))
    .setTimeout(180)
    .build();
  tx.sign(keypair);
  await horizon.submitTransaction(tx);
}

export async function tryBuyUsdc(
  horizon: Horizon.Server,
  keypair: Keypair,
  network: NetworkConfig,
  destAmount: string,
): Promise<boolean> {
  const asset = new Asset(network.usdcCode, network.usdcIssuer);
  const paths = await horizon.strictReceivePaths([Asset.native()], asset, destAmount).call();
  const records = paths.records ?? [];
  if (records.length === 0) return false;
  const best = records[0] as {
    source_amount: string;
    path?: { asset_type: string; asset_code?: string; asset_issuer?: string }[];
  };
  const sendMaxText = formatUsdc((toStroops(best.source_amount) * 110n) / 100n);
  const account = await horizon.loadAccount(keypair.publicKey());
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: network.passphrase })
    .addOperation(
      Operation.pathPaymentStrictReceive({
        sendAsset: Asset.native(),
        sendMax: sendMaxText,
        destination: keypair.publicKey(),
        destAsset: asset,
        destAmount,
        path: (best.path ?? []).map((entry) => {
          if (entry.asset_type === "native") return Asset.native();
          if (!entry.asset_code || !entry.asset_issuer) {
            throw new AppError("PATH_PAYMENT_FAILED", "The payment path was missing an asset code.", 502);
          }
          return new Asset(entry.asset_code, entry.asset_issuer);
        }),
      }),
    )
    .setTimeout(180)
    .build();
  tx.sign(keypair);
  await horizon.submitTransaction(tx);
  return true;
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "Unknown Friendbot error.";
}

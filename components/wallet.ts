"use client";

import { AlbedoModule } from "@creit.tech/stellar-wallets-kit/modules/albedo";
import { MetaMaskModule } from "@creit.tech/stellar-wallets-kit/modules/metamask";
import { LobstrModule } from "@creit.tech/stellar-wallets-kit/modules/lobstr";
import { xBullModule } from "@creit.tech/stellar-wallets-kit/modules/xbull";
import { StellarWalletsKit } from "@creit.tech/stellar-wallets-kit/sdk";
import { Networks } from "@creit.tech/stellar-wallets-kit/types";
import { WAYTERN_FREIGHTER_ID, WayternFreighterModule } from "@/components/freighter-module";

type NetworkName = "testnet" | "mainnet";

let ready = false;

async function loadKit(networkName: NetworkName) {
  const kit = await Promise.resolve(StellarWalletsKit);
  if (!ready) {
    kit.init({
      network: networkName === "mainnet" ? Networks.PUBLIC : Networks.TESTNET,
      selectedWalletId: WAYTERN_FREIGHTER_ID,
      modules: [new WayternFreighterModule(), new MetaMaskModule(), new xBullModule(), new AlbedoModule(), new LobstrModule()],
      authModal: { showInstallLabel: true, hideUnsupportedWallets: false },
    });
    ready = true;
  } else {
    kit.setNetwork(networkName === "mainnet" ? Networks.PUBLIC : Networks.TESTNET);
  }
  return kit;
}

export const METAMASK_TESTNET_MESSAGE =
  "MetaMask on Stellar may require Mainnet and does not support this Testnet network. Use Varial for Testnet.";

const UNSUPPORTED_NETWORK = /unsupported.*(network|chain)|(network|chain).*(not supported|unsupported|unrecognized|mismatch)|wrong network/i;

/** MetaMask may reject Stellar Testnet. Say so plainly instead of showing its raw error. */
export function friendlyWalletError(error: unknown, networkName: NetworkName): Error {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  if (networkName === "testnet" && UNSUPPORTED_NETWORK.test(message)) return new Error(METAMASK_TESTNET_MESSAGE);
  return error instanceof Error ? error : new Error(message || "The wallet did not connect.");
}

export async function connectFreighter(networkName: NetworkName): Promise<string> {
  const kit = await loadKit(networkName);
  try {
    const { address } = await kit.authModal();
    return address;
  } catch (error) {
    throw friendlyWalletError(error, networkName);
  }
}

export async function signWithFreighter(xdr: string, address: string, networkPassphrase: string, networkName: NetworkName): Promise<string> {
  const kit = await loadKit(networkName);
  try {
    const { signedTxXdr } = await kit.signTransaction(xdr, {
      address,
      networkPassphrase,
    });
    return signedTxXdr;
  } catch (error) {
    throw friendlyWalletError(error, networkName);
  }
}

export async function signOwnershipMessage(message: string, address: string, networkPassphrase: string, networkName: NetworkName): Promise<string> {
  const kit = await loadKit(networkName);
  const signed = await kit.signMessage(message, { address, networkPassphrase });
  if (!signed.signedMessage) throw new Error("The wallet did not return a signature.");
  return signed.signedMessage;
}

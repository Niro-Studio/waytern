"use client";

import { AlbedoModule } from "@creit.tech/stellar-wallets-kit/modules/albedo";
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
      modules: [new WayternFreighterModule(), new xBullModule(), new AlbedoModule(), new LobstrModule()],
      authModal: { showInstallLabel: true, hideUnsupportedWallets: false },
    });
    ready = true;
  } else {
    kit.setNetwork(networkName === "mainnet" ? Networks.PUBLIC : Networks.TESTNET);
  }
  return kit;
}

export async function connectFreighter(networkName: NetworkName): Promise<string> {
  const kit = await loadKit(networkName);
  const { address } = await kit.authModal();
  return address;
}

export async function signWithFreighter(xdr: string, address: string, networkPassphrase: string, networkName: NetworkName): Promise<string> {
  const kit = await loadKit(networkName);
  const { signedTxXdr } = await kit.signTransaction(xdr, {
    address,
    networkPassphrase,
  });
  return signedTxXdr;
}

export async function signOwnershipMessage(message: string, address: string, networkPassphrase: string, networkName: NetworkName): Promise<string> {
  const kit = await loadKit(networkName);
  const signed = await kit.signMessage(message, { address, networkPassphrase });
  if (!signed.signedMessage) throw new Error("The wallet did not return a signature.");
  return signed.signedMessage;
}

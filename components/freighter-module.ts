import {
  getAddress,
  getNetworkDetails,
  isConnected,
  requestAccess,
  signAuthEntry,
  signMessage,
  signTransaction,
} from "@stellar/freighter-api";
import { ModuleType, type ModuleInterface } from "@creit.tech/stellar-wallets-kit/types";

export const WAYTERN_FREIGHTER_ID = "freighter";

const ICON =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#598DDC"/><path d="M18 40V24h6.2c3.6 0 5.8 1.8 5.8 4.6 0 1.9-1 3.3-2.6 4l3.4 7.4h-5l-2.8-6.4H22.4V40H18zm4.4-9.6h1.6c1.3 0 2.1-.6 2.1-1.6s-.8-1.6-2.1-1.6h-1.6v3.2zM36.2 40.8c-4.4 0-7.4-2.8-7.4-8.4s3-8.4 7.4-8.4 7.4 2.8 7.4 8.4-3 8.4-7.4 8.4zm0-3.6c1.8 0 2.9-1.5 2.9-4.8s-1.1-4.8-2.9-4.8-2.9 1.5-2.9 4.8 1.1 4.8 2.9 4.8z" fill="#fff"/></svg>',
  );

type KitNetwork = { network: string; networkPassphrase: string };

function fail(error: unknown): never {
  if (error instanceof Error) throw error;
  if (error && typeof error === "object" && "message" in error && (error as { message?: unknown }).message) {
    throw new Error(String((error as { message: unknown }).message));
  }
  throw new Error("Freighter could not complete that request.");
}

function asText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value instanceof Uint8Array) {
    let binary = "";
    for (const byte of value) binary += String.fromCharCode(byte);
    return btoa(binary);
  }
  return "";
}

export class WayternFreighterModule implements ModuleInterface {
  moduleType = ModuleType.HOT_WALLET;
  productId = WAYTERN_FREIGHTER_ID;
  productName = "Freighter";
  productUrl = "https://www.freighter.app/";
  productIcon = ICON;

  async isAvailable(): Promise<boolean> {
    try {
      const response = await isConnected();
      return !response.error && Boolean(response.isConnected);
    } catch {
      return false;
    }
  }

  async getAddress(): Promise<{ address: string }> {
    const response = await requestAccess();
    if (response.error || !response.address) fail(response.error ?? new Error("Allow Freighter to share the account address."));
    return { address: response.address };
  }

  async getNetwork(): Promise<KitNetwork> {
    const response = await getNetworkDetails();
    if (response.error || !response.network || !response.networkPassphrase) {
      fail(response.error ?? new Error("Freighter did not share its network."));
    }
    return { network: response.network, networkPassphrase: response.networkPassphrase };
  }

  async signTransaction(
    xdr: string,
    opts?: { networkPassphrase?: string; address?: string; path?: string; submit?: boolean; submitUrl?: string },
  ): Promise<{ signedTxXdr: string; signerAddress?: string }> {
    const response = await signTransaction(xdr, {
      networkPassphrase: opts?.networkPassphrase,
      address: opts?.address,
    });
    if (response.error || !response.signedTxXdr) fail(response.error ?? new Error("Freighter did not sign the transaction."));
    return { signedTxXdr: response.signedTxXdr, signerAddress: opts?.address };
  }

  async signAuthEntry(authEntry: string, opts?: { accountToSign?: string; address?: string; networkPassphrase?: string }): Promise<{ signedAuthEntry: string; signerAddress?: string }> {
    const response = await signAuthEntry(authEntry, {
      address: opts?.address ?? opts?.accountToSign,
      networkPassphrase: opts?.networkPassphrase,
    });
    const signedAuthEntry = "signedAuthEntry" in response ? response.signedAuthEntry : undefined;
    if (response.error || !signedAuthEntry) fail(response.error ?? new Error("Freighter did not sign the authorization entry."));
    return { signedAuthEntry, signerAddress: opts?.address ?? opts?.accountToSign };
  }

  async signMessage(message: string, opts?: { address?: string; networkPassphrase?: string }): Promise<{ signedMessage: string; signerAddress?: string }> {
    const response = await signMessage(message, { address: opts?.address, networkPassphrase: opts?.networkPassphrase });
    const signedMessage = asText(response.signedMessage);
    if (response.error || !signedMessage) fail(response.error ?? new Error("Freighter did not sign the message."));
    return { signedMessage, signerAddress: opts?.address };
  }

  async getAddressSilently(): Promise<{ address: string }> {
    const response = await getAddress();
    if (response.error || !response.address) fail(response.error ?? new Error("Freighter has no connected account."));
    return { address: response.address };
  }
}

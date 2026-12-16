import { Keypair } from "@stellar/stellar-sdk";

export function verifySep53Message(address: string, message: string, signature: string): boolean {
  return Keypair.fromPublicKey(address).verifyMessage(message, signatureBytes(signature));
}

function signatureBytes(signature: string): Buffer {
  const trimmed = signature.trim();
  if (/^[0-9a-fA-F]{128}$/.test(trimmed)) return Buffer.from(trimmed, "hex");
  const decoded = Buffer.from(trimmed, "base64");
  if (decoded.length !== 64) throw new Error("The signature is not a Stellar message signature.");
  return decoded;
}

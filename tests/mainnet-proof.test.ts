import { StrKey } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { explorerContractUrl, explorerTxUrl, networkPreset } from "@/lib/config";
import { APP } from "@/lib/i18n-app";
import { MAINNET_PROOF } from "@/lib/mainnet-proof";
import { reflectorContracts } from "@/lib/stellar/reflector-math";

describe("Mainnet proof", () => {
  it("lists valid contract ids and transaction hashes", () => {
    for (const id of [MAINNET_PROOF.lifecycle.contract, MAINNET_PROOF.dispute.contract, networkPreset("mainnet").usdcContractId, ...Object.values(reflectorContracts("mainnet"))]) {
      expect(StrKey.isValidContract(id)).toBe(true);
    }
    for (const hash of [MAINNET_PROOF.lifecycle.releaseTx, MAINNET_PROOF.dispute.resolutionTx]) {
      expect(hash).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it("builds Stellar Expert links on the public network from the config map", () => {
    const explorer = networkPreset("mainnet").explorerUrl;
    expect(explorerTxUrl(MAINNET_PROOF.lifecycle.releaseTx, explorer)).toBe(`${explorer}/tx/${MAINNET_PROOF.lifecycle.releaseTx}`);
    expect(explorerContractUrl(MAINNET_PROOF.dispute.contract, explorer)).toContain("/explorer/public/contract/");
  });

  it("has the same four walkthrough steps in English and Spanish", () => {
    expect(APP.en.proof.walk).toHaveLength(4);
    expect(APP.es.proof.walk).toHaveLength(4);
  });

  it("names every wallet step the signing summary can show", () => {
    const steps = ["deploy", "fund", "evidence", "approve", "release", "dispute", "resolve"];
    expect(Object.keys(APP.en.sign.actions).sort()).toEqual([...steps].sort());
    expect(Object.keys(APP.es.sign.actions).sort()).toEqual([...steps].sort());
  });
});

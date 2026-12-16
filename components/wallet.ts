export async function connectFreighter(networkName: "testnet" | "mainnet"): Promise<string> {
  const kit = await loadKit(networkName);
  const { address } = await kit.authModal();
  return address;
}

export async function signWithFreighter(xdr: string, address: string, passphrase: string, networkName: "testnet" | "mainnet"): Promise<string> {
  const kit = await loadKit(networkName);
  const signed = await kit.signTransaction(xdr, { address, networkPassphrase: passphrase });
  return signed.signedTxXdr;
}

async function loadKit(networkName: "testnet" | "mainnet") {
  const { StellarWalletsKit, Networks } = await import("@creit.tech/stellar-wallets-kit");
  const { FreighterModule, FREIGHTER_ID } = await import("@creit.tech/stellar-wallets-kit/modules/freighter");
  StellarWalletsKit.init({
    network: networkName === "mainnet" ? Networks.PUBLIC : Networks.TESTNET,
    selectedWalletId: FREIGHTER_ID,
    modules: [new FreighterModule()],
  });
  return StellarWalletsKit;
}

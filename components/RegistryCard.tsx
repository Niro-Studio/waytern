import { explorerContractUrl, getRegistryContractId } from "@/lib/config";
import type { AppDict } from "@/lib/i18n-app";
import { getTotalReceipts } from "@/lib/stellar/waytern-registry";

/** The live registry contract and its receipt count, or nothing when no contract is configured. */
export async function RegistryCard({ t }: { t: AppDict["onchain"] }) {
  const contractId = getRegistryContractId();
  if (!contractId) return null;
  const total = await getTotalReceipts({ contractId });
  return (
    <section className="box oc-card" aria-labelledby="oc-card-title">
      <h2 id="oc-card-title">{t.registryTitle}</h2>
      <p>{t.registryBody}</p>
      <dl className="dc-items">
        <div>
          <dt>{t.registryContract}</dt>
          <dd className="mono dc-contract"><a href={explorerContractUrl(contractId)} target="_blank" rel="noopener noreferrer">{contractId}</a></dd>
        </div>
        {total.configured && total.ok ? (
          <div>
            <dt>{t.registryReceipts}</dt>
            <dd className="mono">{total.value}</dd>
          </div>
        ) : null}
      </dl>
    </section>
  );
}

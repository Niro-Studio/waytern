import type { Metadata } from "next";
import { explorerContractUrl, explorerTxUrl, networkPreset } from "@/lib/config";
import { MAINNET_PROOF } from "@/lib/mainnet-proof";
import { APP } from "@/lib/i18n-app";
import { getLang } from "@/lib/i18n-server";
import { reflectorContracts } from "@/lib/stellar/reflector-math";
import { RegistryCard } from "@/components/RegistryCard";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = APP[await getLang()].proof;
  return { title: t.eyebrow, description: t.metaDescription, openGraph: { title: `${t.title} · Waytern`, description: t.metaDescription } };
}

export default async function ProofPage() {
  const lang = await getLang();
  const t = APP[lang].proof;
  const main = networkPreset("mainnet");
  const oracles = reflectorContracts("mainnet");
  const explorer = main.explorerUrl;
  const contract = (id: string) => explorerContractUrl(id, explorer);
  const cards = [
    { title: t.lifecycle.title, body: t.lifecycle.body, contract: MAINNET_PROOF.lifecycle.contract, tx: MAINNET_PROOF.lifecycle.releaseTx },
    { title: t.dispute.title, body: t.dispute.body, contract: MAINNET_PROOF.dispute.contract, tx: MAINNET_PROOF.dispute.resolutionTx },
  ];
  const refs = [
    { label: t.usdc, id: main.usdcContractId },
    { label: t.cex, id: oracles.cex },
    { label: t.fx, id: oracles.fx },
  ];
  return (
    <main className="ap pf">
      <p className="lp2-mono">[ {t.eyebrow} ]</p>
      <h1 className="ap-title">{t.title}</h1>
      <p className="ap-lead">{t.lead}</p>

      <section aria-labelledby="pf-walk">
        <h2 id="pf-walk">{t.walkTitle}</h2>
        <ol className="pf-walk">
          {t.walk.map((step, index) => (
            <li key={step.t}>
              <span className="n" aria-hidden="true">{index + 1}</span>
              <div>
                <b>{step.t}</b>
                <p>{step.p}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="pf-tx">
        <h2 id="pf-tx">{t.txTitle}</h2>
        <div className="pf-cards">
          {cards.map((card) => (
            <article key={card.title} className="box pf-card">
              <h3>{card.title}</h3>
              <p>{card.body}</p>
              <dl>
                <dt>{t.contract}</dt>
                <dd className="mono dc-contract"><a href={contract(card.contract)} target="_blank" rel="noopener noreferrer">{card.contract}</a></dd>
                <dt>{t.tx}</dt>
                <dd className="mono dc-contract"><a href={explorerTxUrl(card.tx, explorer)} target="_blank" rel="noopener noreferrer">{card.tx}</a></dd>
              </dl>
              <a className="btn secondary" href={explorerTxUrl(card.tx, explorer)} target="_blank" rel="noopener noreferrer">{t.open}</a>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="pf-ref">
        <h2 id="pf-ref">{t.contractsTitle}</h2>
        <dl className="dc-items">
          {refs.map((ref) => (
            <div key={ref.id}>
              <dt>{ref.label}</dt>
              <dd className="mono dc-contract"><a href={contract(ref.id)} target="_blank" rel="noopener noreferrer">{ref.id}</a></dd>
            </div>
          ))}
          <div>
            <dt>{t.issuer}</dt>
            <dd className="mono dc-contract"><a href={`${explorer}/asset/${main.usdcCode}-${main.usdcIssuer}`} target="_blank" rel="noopener noreferrer">{main.usdcIssuer}</a></dd>
          </div>
        </dl>
      </section>

      <RegistryCard t={APP[lang].onchain} />

      <section className="pf-notes">
        <h2>{t.feesTitle}</h2>
        <p>{t.feesBody}</p>
        <h2>{t.walletTitle}</h2>
        <p>{t.walletBody}</p>
        <p className="pf-links">
          <a className="btn primary" href="/campaigns">{t.start}</a>
          <a className="btn secondary" href="/docs">{t.docs}</a>
        </p>
      </section>
    </main>
  );
}

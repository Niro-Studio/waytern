import type { Metadata } from "next";
import { explorerContractUrl, getNetwork, networkPreset } from "@/lib/config";
import { APP } from "@/lib/i18n-app";
import { getLang } from "@/lib/i18n-server";
import { reflectorContracts } from "@/lib/stellar/reflector-math";
import { RegistryCard } from "@/components/RegistryCard";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = APP[await getLang()].docs;
  return { title: t.eyebrow, description: t.metaDescription, openGraph: { title: `${t.title} · Waytern`, description: t.metaDescription } };
}

export default async function DocsPage() {
  const lang = await getLang();
  const t = APP[lang].docs;
  const network = getNetwork();
  const contracts = reflectorContracts(network.name);
  // Production values come from the single network map in lib/config.ts, never from copied text.
  const main = networkPreset("mainnet");
  const tokens: Record<string, string> = { "{passphrase}": main.passphrase, "{usdcIssuer}": main.usdcIssuer, "{usdcContract}": main.usdcContractId, "{twApi}": main.trustlessWorkApiUrl };
  const value = (text: string) => tokens[text] ?? text;
  const toc = (
    <ol>
      {t.sections.map((section) => (
        <li key={section.id}><a href={`#${section.id}`}>{section.title}</a></li>
      ))}
    </ol>
  );
  return (
    <main className="ap dc">
      <p className="lp2-mono">[ {t.eyebrow} ]</p>
      <h1 className="ap-title">{t.title}</h1>
      <p className="ap-lead">{t.lead}</p>
      <div className="dc-layout">
        <nav className="dc-toc" aria-label={t.toc}>
          <details className="dc-toc-m">
            <summary>{t.toc}</summary>
            {toc}
          </details>
          <div className="dc-toc-d">
            <h2>{t.toc}</h2>
            {toc}
          </div>
        </nav>
        <article className="dc-body">
          {t.sections.map((section) => (
            <section key={section.id} id={section.id} className="dc-sec">
              <h2>{section.title}</h2>
              {section.body.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              {section.items.length > 0 ? (
                <dl className="dc-items">
                  {section.items.map((item) => (
                    <div key={item.t}>
                      <dt>{item.t}</dt>
                      <dd className={/^[CG][A-Z2-7]{55}$/.test(value(item.p)) ? "mono dc-contract" : undefined}>{value(item.p)}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              {"after" in section && section.after ? section.after.map((paragraph) => <p key={paragraph}>{paragraph}</p>) : null}
              {"link" in section && section.link ? (
                <>
                  {(["mainnet", "testnet"] as const).map((name) => {
                    const set = reflectorContracts(name);
                    const explorer = name === "mainnet" ? "https://stellar.expert/explorer/public" : "https://stellar.expert/explorer/testnet";
                    return (
                      <div key={name}>
                        <h3>{name === "mainnet" ? t.mainnetLabel : t.testnetLabel}</h3>
                        <dl className="dc-items">
                          <div>
                            <dt>{APP[lang].analytics.reflector}</dt>
                            <dd className="mono dc-contract"><a href={explorerContractUrl(set.cex, explorer)} target="_blank" rel="noopener noreferrer">{set.cex}</a></dd>
                          </div>
                          <div>
                            <dt>{APP[lang].oracle.contractFx}</dt>
                            <dd className="mono dc-contract"><a href={explorerContractUrl(set.fx, explorer)} target="_blank" rel="noopener noreferrer">{set.fx}</a></dd>
                          </div>
                        </dl>
                      </div>
                    );
                  })}
                  <p><a href={explorerContractUrl(contracts.cex, network.explorerUrl)} target="_blank" rel="noopener noreferrer">{section.link}</a></p>
                </>
              ) : null}
            </section>
          ))}
          <RegistryCard t={APP[lang].onchain} />
        </article>
      </div>
    </main>
  );
}

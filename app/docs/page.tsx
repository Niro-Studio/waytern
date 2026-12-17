import type { Metadata } from "next";
import { explorerContractUrl } from "@/lib/config";
import { APP } from "@/lib/i18n-app";
import { getLang } from "@/lib/i18n-server";
import { REFLECTOR_CEX_CONTRACT } from "@/lib/stellar/reflector-math";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = APP[await getLang()].docs;
  return { title: t.eyebrow, description: t.metaDescription, openGraph: { title: `${t.title} · Waytern`, description: t.metaDescription } };
}

export default async function DocsPage() {
  const t = APP[await getLang()].docs;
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
                      <dd className={item.p.startsWith("CC") ? "mono dc-contract" : undefined}>{item.p}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              {"after" in section && section.after ? section.after.map((paragraph) => <p key={paragraph}>{paragraph}</p>) : null}
              {"link" in section && section.link ? (
                <p><a href={explorerContractUrl(REFLECTOR_CEX_CONTRACT, "https://stellar.expert/explorer/testnet")} target="_blank" rel="noreferrer">{section.link}</a></p>
              ) : null}
            </section>
          ))}
        </article>
      </div>
    </main>
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { explorerAccountUrl } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { loadPublicProfile } from "@/lib/domain/public-profile";
import { DICT } from "@/lib/i18n";
import { APP } from "@/lib/i18n-app";
import { getLang } from "@/lib/i18n-server";
import { Avatar, SocialPills } from "@/components/Person";
import { OnChainBadges } from "@/components/OnChainBadges";
import { getRegistryReputation } from "@/lib/stellar/waytern-registry";
import { socialLinks } from "@/lib/profile-links";
import { shortAddress } from "@/lib/stellar/addresses";

export const dynamic = "force-dynamic";

const KEY = /^G[A-Z2-7]{55}$/;

export async function generateMetadata({ params }: { params: Promise<{ address: string }> }): Promise<Metadata> {
  const { address } = await params;
  if (!KEY.test(address)) return {};
  const data = await loadPublicProfile(getDb(), address);
  const name = data.profile?.displayName ?? shortAddress(address);
  return { title: name, description: data.profile?.bio ?? undefined };
}

export default async function PublicProfilePage({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!KEY.test(address)) notFound();
  const lang = await getLang();
  const t = APP[lang];
  const p = t.profile;
  const common = DICT[lang].common;
  const [data, reputation] = await Promise.all([loadPublicProfile(getDb(), address), getRegistryReputation(address)]);
  const { profile } = data;
  const name = profile?.displayName ?? shortAddress(address);
  return (
    <main className="ap pub">
      <section className="card pub-head">
        <Avatar name={name} src={profile?.avatarUrl} size="lg" />
        <div>
          <h1 className="ap-title">{profile ? name : p.notFound}</h1>
          {profile ? <span className="chip">{p.roles[profile.role]}</span> : <p className="muted">{p.notFoundBody}</p>}
          {profile?.bio ? <p className="pub-bio">{profile.bio}</p> : null}
          {profile ? <SocialPills links={socialLinks(profile)} hint={p.visit} /> : null}
          <OnChainBadges data={reputation} t={t.onchain} />
          <p className="small">
            <a className="hash" href={explorerAccountUrl(address)} target="_blank" rel="noopener noreferrer" title={address}>{shortAddress(address)}</a>
          </p>
        </div>
      </section>
      {profile?.storyImageUrl ? (
        <figure className="pub-story">
          <img src={profile.storyImageUrl} alt={p.memberOf.replace("{name}", name)} loading="lazy" />
        </figure>
      ) : null}

      <section className="acc-section" aria-labelledby="pub-created">
        <h2 id="pub-created">{p.created}</h2>
        {data.campaigns.length === 0 ? <p className="muted">{p.noCreated}</p> : (
          <div className="acc-list">
            {data.campaigns.map((campaign) => (
              <a className="card acc-card" key={campaign.slug} href={`/c/${campaign.slug}`}>
                <b>{campaign.title}</b>
                <div className="small muted">{common.categories[campaign.category as keyof typeof common.categories] ?? campaign.category}</div>
                <div className="small">{t.account.raisedOf.replace("{raised}", `$${campaign.raised}`).replace("{total}", `$${campaign.total}`)}</div>
                <div className="bar"><i style={{ width: `${Math.min(campaign.percent, 100)}%` }} /></div>
              </a>
            ))}
          </div>
        )}
      </section>

      {profile?.role === "sponsor" || data.sponsored.length > 0 ? (
        <section className="acc-section" aria-labelledby="pub-spots">
          <h2 id="pub-spots">{p.sponsored}</h2>
          {data.sponsored.length === 0 ? <p className="muted">{p.noSponsored}</p> : (
            <div className="acc-list">
              {data.sponsored.map((item) => (
                <div className="card acc-card" key={item.id}>
                  <a href={`/c/${item.campaignSlug}`}><b>{item.campaignTitle}</b></a>
                  <div className="small">{item.spotName} · <span className="mono">${item.priceUsdc} USDC</span></div>
                  {item.txUrl ? <a className="small" href={item.txUrl} target="_blank" rel="noopener noreferrer">{p.viewTx}</a> : null}
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}
    </main>
  );
}

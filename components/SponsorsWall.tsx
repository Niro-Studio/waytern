"use client";

import { motion } from "framer-motion";
import { useI18n } from "@/components/I18n";
import { initials } from "@/lib/present";
import { shortAddress } from "@/lib/stellar/addresses";
import type { WallEntry } from "@/lib/domain/milestones";

/** "Backed by": who funded this campaign, what they covered and the recognition they get. */
export function SponsorsWall({ entries, explorerBase, isExample }: { entries: WallEntry[]; explorerBase: string; isExample: boolean }) {
  const { t } = useI18n();
  const c = t.campaign;
  return (
    <section className="sponsors bw" aria-labelledby="bw-title">
      <h2 id="bw-title">{c.backedBy} {isExample ? <span className="chip example">{c.example}</span> : null}</h2>
      {entries.length === 0 ? (
        <div className="bw-empty">
          <img src="/brand/isotipo-gradient.png" alt="" width={44} height={36} />
          <p>{c.backedEmpty}</p>
          <a className="btn primary sm" href="#sponsor">{c.backedCta}</a>
        </div>
      ) : (
        <ul className="bw-list">
          {entries.map((entry, index) => {
            const name = entry.name || shortAddress(entry.address);
            const profileHref = entry.hasProfile ? `/u/${entry.address}` : null;
            const href = profileHref ?? (entry.url || `${explorerBase}/account/${entry.address}`);
            return (
              <motion.li
                className="bw-card"
                key={entry.key}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-40px" }}
                transition={{ duration: 0.35, delay: Math.min(index, 4) * 0.06 }}
              >
                <a className="bw-who" href={href} {...(profileHref ? {} : { target: "_blank", rel: "noopener noreferrer" })}>
                  {entry.logoUrl ? <img src={entry.logoUrl} alt="" /> : <span className="avatar">{initials(name)}</span>}
                  <span>
                    <b className={entry.name ? undefined : "hash"}>{name}</b>
                    <span className="small muted mono">${entry.amountUsdc} USDC</span>
                  </span>
                </a>
                <div className="bw-meta">
                  <span className={`chip ${entry.released ? "released" : "funded"}`}>{entry.released ? c.wallReleased : c.wallHeld}</span>
                  <span className="chip example">
                    {entry.coverage === "full" ? c.fullCampaign : `${c.covered}: ${entry.milestones.join(", ")}`}
                  </span>
                </div>
                {entry.recognition ? (
                  <p className="bw-rec"><b>{c.recognitionLabel}:</b> {entry.recognition}</p>
                ) : null}
              </motion.li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

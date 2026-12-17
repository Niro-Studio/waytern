"use client";

import { motion } from "framer-motion";
import { itemVariants, Reveal, StaggerList } from "@/components/landing/motion";

export function WhyEscrow({ explorerUrl }: { explorerUrl: string }) {
  return (
    <section className="lp2-dark" id="escrow">
      <div className="lp2-stripes" aria-hidden="true" />
      <div className="lp2-dark-in">
        <Reveal className="lp2-head">
          <p className="lp2-mono on-dark">[ Why escrow ]</p>
          <h2 className="lp2-h2">Rules you can <span className="lp2-grad dark">check yourself.</span></h2>
        </Reveal>
        <StaggerList className="lp2-grid lp2-three">
          <motion.li variants={itemVariants} className="lp2-glass">
            <h3>On-chain transparency</h3>
            <p>Every funding and release is a Stellar transaction. Each one links to its hash on Stellar Expert.</p>
            <a href={explorerUrl}>Open Stellar Expert</a>
          </motion.li>
          <motion.li variants={itemVariants} className="lp2-glass">
            <h3>Release by milestone</h3>
            <p>USDC for a milestone moves only when its condition is met and the sponsor approves the proof.</p>
          </motion.li>
          <motion.li variants={itemVariants} className="lp2-glass">
            <h3>Not held by Waytern</h3>
            <p>The contract holds the funds, not us. Sponsors and builders sign in their own wallets.</p>
          </motion.li>
        </StaggerList>
      </div>
    </section>
  );
}

"use client";

import { motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { useRef } from "react";
import { itemVariants, Reveal, StaggerList } from "@/components/landing/motion";

/** Official brand stripes. Parallax on scroll, and they lean toward the cursor. */
export function WhyEscrow({ explorerUrl }: { explorerUrl: string }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const scrollX = useTransform(scrollYProgress, [0, 1], [60, -180]);
  const lean = useSpring(useMotionValue(0), { stiffness: 60, damping: 18 });
  const x = useTransform([scrollX, lean], ([a, b]) => (a as number) + (b as number));
  const gx = useSpring(useMotionValue(0), { stiffness: 80, damping: 20 });
  const gy = useSpring(useMotionValue(0), { stiffness: 80, damping: 20 });

  return (
    <section
      className="lp2-stripes-section"
      id="escrow"
      ref={ref}
      onPointerMove={(event) => {
        if (reduce) return;
        const rect = event.currentTarget.getBoundingClientRect();
        lean.set((0.5 - (event.clientX - rect.left) / rect.width) * 90);
        gx.set(event.clientX - rect.left - 200);
        gy.set(event.clientY - rect.top - 200);
      }}
    >
      <motion.div className="lp2-stripes" aria-hidden="true" style={reduce ? undefined : { x }} />
      <motion.div className="lp2-stripes-glow" aria-hidden="true" style={reduce ? undefined : { x: gx, y: gy }} />
      <div className="lp2-grain" aria-hidden="true" />
      <div className="lp2-stripes-in">
        <Reveal className="lp2-head">
          <p className="lp2-mono">[ Why escrow ]</p>
          <h2 className="lp2-h2">Rules you can check yourself.</h2>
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

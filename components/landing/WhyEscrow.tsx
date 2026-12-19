"use client";

import { motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { useRef } from "react";
import { itemVariants, Reveal, StaggerList } from "@/components/landing/motion";
import type { Dict } from "@/lib/i18n";

/** Official brand stripes. Parallax on scroll, and they lean toward the cursor. */
export function WhyEscrow({ explorerUrl, t }: { explorerUrl: string; t: Dict["escrow"] }) {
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
          <p className="lp2-mono">{t.eyebrow}</p>
          <h2 className="lp2-h2">{t.title}</h2>
        </Reveal>
        <StaggerList className="lp2-grid lp2-three">
          <motion.li variants={itemVariants} className="lp2-glass">
            <h3>{t.a.t}</h3>
            <p>{t.a.p}</p>
            <a href={explorerUrl} target="_blank" rel="noopener noreferrer">{t.a.link}</a>
            <a href="/proof">{t.proofLink}</a>
          </motion.li>
          <motion.li variants={itemVariants} className="lp2-glass">
            <h3>{t.b.t}</h3>
            <p>{t.b.p}</p>
          </motion.li>
          <motion.li variants={itemVariants} className="lp2-glass">
            <h3>{t.c.t}</h3>
            <p>{t.c.p}</p>
          </motion.li>
        </StaggerList>
      </div>
    </section>
  );
}

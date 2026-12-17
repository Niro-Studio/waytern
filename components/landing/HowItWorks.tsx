"use client";

import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useEffect, useRef, useState } from "react";

export type Step = { id: string; label: string; title: string; body: string };

/**
 * Sticky scrollytelling. The section is tall; the stage stays pinned while the
 * scroll advances steps 1 to 4, fills a progress bar and moves a USDC coin from
 * the sponsor wallet to the escrow and then to the builder.
 */
export function HowItWorks({ steps }: { steps: Step[] }) {
  const reduce = useReducedMotion();
  const sectionRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [trackWidth, setTrackWidth] = useState(0);

  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start start", "end end"] });
  useMotionValueEvent(scrollYProgress, "change", (value) => {
    setActive(Math.min(steps.length - 1, Math.max(0, Math.floor(value * steps.length))));
  });

  useEffect(() => {
    const node = trackRef.current;
    if (!node) return;
    const update = () => setTrackWidth(node.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Coin: sponsor (0) -> escrow (0.5) -> builder (1). Holds at each station.
  const coinPos = useTransform(scrollYProgress, [0, 0.25, 0.5, 0.75, 1], [0, 0, 0.5, 0.5, 1]);
  const coinX = useTransform(coinPos, (value) => value * Math.max(0, trackWidth - 44));
  const barScale = useTransform(scrollYProgress, [0, 1], [0.04, 1]);

  const lit = [[0], [0], [1], [1, 2]][active] ?? [];

  if (reduce) {
    return (
      <ol className="lp2-grid lp2-four lp2-static-steps">
        {steps.map((step) => (
          <li className="lp2-card" key={step.id}>
            <span className="lp2-label">[ {step.label} ]</span>
            <h3>{step.title}</h3>
            <p>{step.body}</p>
          </li>
        ))}
      </ol>
    );
  }

  return (
    <div className="lp2-story" ref={sectionRef} style={{ height: `${steps.length * 85}svh` }}>
      <div className="lp2-story-stage">
        <div className="lp2-story-grid">
          <div className="lp2-story-text">
            <p className="lp2-mono">[ Step {steps[active].label} of {String(steps.length).padStart(2, "0")} ]</p>
            <ol className="lp2-story-list">
              {steps.map((step, index) => (
                <li key={step.id} className={index === active ? "active" : undefined} aria-current={index === active ? "step" : undefined}>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </li>
              ))}
            </ol>
            <div className="lp2-progress" role="progressbar" aria-label="How it works progress" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={active + 1}>
              <motion.i style={{ scaleX: barScale }} />
            </div>
          </div>

          <div className="lp2-visual" aria-hidden="true">
            <div className="lp2-nodes">
              {["Sponsor wallet", "Escrow contract", "Builder wallet"].map((name, index) => (
                <div key={name} className={`lp2-node${lit.includes(index) ? " on" : ""}`}>
                  <span className="lp2-mono">{String(index + 1).padStart(2, "0")}</span>
                  {name}
                </div>
              ))}
            </div>
            <div className="lp2-track" ref={trackRef}>
              <div className="lp2-track-line" />
              <motion.div className="lp2-coin" style={{ x: coinX }}>
                <span>$</span>
              </motion.div>
            </div>
            <p className="lp2-visual-cap">
              {["Campaign created with milestones", "Sponsor signs the funding", "USDC held by the escrow contract", "Proof approved, USDC released"][active]}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

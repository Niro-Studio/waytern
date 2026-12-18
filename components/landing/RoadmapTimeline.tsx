"use client";

import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { useRef } from "react";
import { Reveal } from "@/components/landing/motion";
import type { Dict } from "@/lib/i18n";

type Item = { key: string; label: string; title: string; body: string; badge?: { text: string; live: boolean } };

function Group({ title, items, kind }: { title: string; items: Item[]; kind: "flow" | "road" }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  // The glowing track fills as this group scrolls through the middle of the viewport.
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 65%", "end 45%"] });
  const smooth = useSpring(scrollYProgress, { stiffness: 120, damping: 28, mass: 0.4 });
  const fill = useTransform(smooth, [0, 1], [0, 1]);
  return (
    <div className={`rm-group rm-${kind}`} ref={ref}>
      <h3 className="rm-title">{title}</h3>
      <div className="rm-track" aria-hidden="true">
        <motion.span className="rm-fill" style={{ scaleY: reduce ? 1 : fill }} />
      </div>
      <ol className="rm-list">
        {items.map((item) => (
          <li className="rm-item" key={item.key}>
            <motion.span
              className="rm-dot"
              aria-hidden="true"
              initial={reduce ? false : { scale: 0.6, backgroundColor: "#ffffff" }}
              whileInView={{ scale: 1, backgroundColor: "#FD7118" }}
              viewport={{ margin: "0px 0px -45% 0px" }}
              transition={{ type: "spring", stiffness: 300, damping: 20 }}
            />
            <Reveal className="rm-card">
              <span className="rm-label">{item.label}</span>
              <h4>
                {item.title}
                {item.badge ? <em className={item.badge.live ? "live" : ""}>{item.badge.text}</em> : null}
              </h4>
              <p>{item.body}</p>
            </Reveal>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The escrow flow and the product roadmap on one scroll-progress timeline. */
export function RoadmapTimeline({ t }: { t: Dict["story"]["roadmap"] }) {
  const flow: Item[] = t.flow.map((step) => ({ key: step.label, label: step.label, title: step.title, body: step.body }));
  const road: Item[] = t.road.map((entry) => ({ key: entry.title, label: entry.label, title: entry.title, body: entry.body, badge: { text: entry.status, live: entry.live } }));
  return (
    <section className="lp2-section rm" id="how">
      <Reveal className="lp2-head">
        <p className="lp2-mono">{t.eyebrow}</p>
        <h2 className="lp2-h2">{t.titleA}<span className="lp2-grad">{t.titleB}</span></h2>
        <p className="lp2-sub">{t.sub}</p>
      </Reveal>
      <div className="rm-cols">
        <Group title={t.flowTitle} items={flow} kind="flow" />
        <Group title={t.roadTitle} items={road} kind="road" />
      </div>
    </section>
  );
}

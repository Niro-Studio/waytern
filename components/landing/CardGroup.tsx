"use client";

import { motion } from "framer-motion";
import { useState } from "react";
import { itemVariants, StaggerList } from "@/components/landing/motion";

export type CardItem = {
  id: string;
  label: string;
  title: string;
  body: string;
  lines?: { k: string; v: string }[];
};

function Plus() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M7 1v12M1 7h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** Cards where one is active (filled with the brand gradient); hover, focus or tap moves it. */
export function CardGroup({ items, className }: { items: CardItem[]; className: string }) {
  const [active, setActive] = useState(0);
  return (
    <StaggerList className={className}>
      {items.map((item, index) => {
        const on = index === active;
        return (
          <motion.li
            key={item.id}
            variants={itemVariants}
            className={`lp2-card${on ? " on" : ""}`}
            onPointerEnter={() => setActive(index)}
            onFocus={() => setActive(index)}
          >
            <div className="lp2-blob" aria-hidden="true" />
            <span className="lp2-label">[ {item.label} ]</span>
            <h3>{item.title}</h3>
            <p>{item.body}</p>
            {item.lines?.map((line) => (
              <p className="lp2-line" key={line.k}>
                <b>{line.k}</b> {line.v}
              </p>
            ))}
            <button type="button" className="lp2-plus" aria-pressed={on} aria-label={`Highlight: ${item.title}`} onClick={() => setActive(index)}>
              <Plus />
            </button>
          </motion.li>
        );
      })}
    </StaggerList>
  );
}

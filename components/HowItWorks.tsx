"use client";

import { useEffect, useRef, useState } from "react";

type Step = { n: string; title: string; body: string };

// Which node of the money flow is lit at each step.
const NODES = ["Sponsor wallet", "Escrow contract", "Builder wallet"];
const LIT: number[][] = [[], [0], [1], [1, 2]];

/** Sticky stage plus a list of steps; the active step follows the scroll. */
export function HowItWorks({ steps }: { steps: Step[] }) {
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.i));
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    refs.current.forEach((node) => node && observer.observe(node));
    return () => observer.disconnect();
  }, []);

  const lit = LIT[active] ?? [];
  const current = steps[active];

  return (
    <div className="lp-story" style={{ "--prog": (active + 1) / steps.length } as React.CSSProperties}>
      <div className="lp-story-stage" aria-live="polite">
        <div className="lp-story-n">{current.n}</div>
        <p className="lp-story-title">{current.title}</p>
        <div className="lp-flow" aria-hidden="true">
          {NODES.map((name, index) => (
            <div key={name} className={`lp-node${lit.includes(index) ? " on" : ""}`}>{name}</div>
          ))}
          <div className="lp-track"><i /></div>
        </div>
      </div>
      <ol className="lp-story-list">
        {steps.map((step, index) => (
          <li
            key={step.n}
            data-i={index}
            ref={(node) => {
              refs.current[index] = node;
            }}
            className={`lp-story-step${index === active ? " active" : ""}`}
            onPointerEnter={() => setActive(index)}
          >
            <span className="lp-n">{step.n}</span>
            <h3>{step.title}</h3>
            <p>{step.body}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

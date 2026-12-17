"use client";

import { HoverCard, PlusButton } from "@/components/landing/HoverCard";
import { StaggerList } from "@/components/landing/motion";

export type CardItem = {
  id: string;
  label: string;
  title: string;
  body: string;
  lines?: { k: string; v: string }[];
};

/** A group of white cards that take the brand gradient on hover, focus or tap. */
export function CardGroup({ items, className }: { items: CardItem[]; className: string }) {
  return (
    <StaggerList className={className}>
      {items.map((item) => (
        <HoverCard key={item.id} tabIndex={0}>
          <span className="lp2-label">[ {item.label} ]</span>
          <h3>{item.title}</h3>
          <p>{item.body}</p>
          {item.lines?.map((line) => (
            <p className="lp2-line" key={line.k}>
              <b>{line.k}</b> {line.v}
            </p>
          ))}
          <PlusButton />
        </HoverCard>
      ))}
    </StaggerList>
  );
}

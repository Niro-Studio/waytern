"use client";

import { CommunityDiagram, IndividualDiagram, StepIllustration } from "@/components/landing/Illustrations";
import { HoverCard, PlusButton } from "@/components/landing/HoverCard";
import { StaggerList } from "@/components/landing/motion";
import type { Dict } from "@/lib/i18n";

/** "Two kinds of campaign": a title, one line and a small diagram per card. */
export function CaseCards({ t }: { t: Dict["cases"] }) {
  return (
    <StaggerList className="lp2-grid lp2-two">
      {t.items.map((item, index) => (
        <HoverCard key={item.label} tabIndex={0}>
          <span className="lp2-label">[ {item.label} ]</span>
          <h3>{item.title}</h3>
          <p>{item.body}</p>
          {index === 0 ? (
            <IndividualDiagram who={t.individual.who} chips={t.individual.chips} progress={t.individual.progress} />
          ) : (
            <CommunityDiagram who={t.community.who} stages={t.community.stages} />
          )}
          <PlusButton />
        </HoverCard>
      ))}
    </StaggerList>
  );
}

/** "How it works": an animated illustration per step. */
export function StepCards({ steps }: { steps: Dict["how"]["steps"] }) {
  return (
    <StaggerList className="lp2-grid lp2-four">
      {steps.map((step, index) => (
        <HoverCard key={step.label} tabIndex={0}>
          <StepIllustration index={index} />
          <span className="lp2-label">[ {step.label} ]</span>
          <h3>{step.title}</h3>
          <p>{step.body}</p>
          <PlusButton />
        </HoverCard>
      ))}
    </StaggerList>
  );
}

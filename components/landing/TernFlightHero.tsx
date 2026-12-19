"use client";

import dynamic from "next/dynamic";
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import type { CaseGroup } from "@/lib/i18n";
import { SplitText, TiltedCard } from "@/components/landing/motion";
import type { Dict } from "@/lib/i18n";

const TernScene3D = dynamic(() => import("@/components/landing/TernScene3D"), { ssr: false });

type Mode = "pending" | "3d" | "static";
type Story = Dict["hero"]["story"];
type PostData = Story["problem"]["posts"][number];

/** 3D on every screen size. The static story is only for reduced motion or a WebGL context that fails to start. */
function useFlightMode(): [Mode, () => void] {
  const reduce = useReducedMotion();
  const [mode, setMode] = useState<Mode>("pending");
  useEffect(() => {
    setMode(reduce ? "static" : "3d");
  }, [reduce]);
  return [mode, () => setMode("static")];
}

/** One beat of the story. It fades and lifts in and out as the scroll progress crosses its range. */
function Beat({
  progress,
  range,
  className,
  children,
  label,
  startVisible = false,
}: {
  progress: MotionValue<number>;
  startVisible?: boolean;
  /** [in start, in end, out start, out end] */
  range: [number, number, number, number];
  className: string;
  children: React.ReactNode;
  label: string;
}) {
  // The first beat is already in view at scroll 0, so it only has an exit.
  const input = startVisible ? [range[0], range[2], range[3]] : range;
  const pick = (all: number[]) => (startVisible ? [all[1]!, all[2]!, all[3]!] : all);
  const opacity = useTransform(progress, input, pick([0, 1, 1, 0]));
  const y = useTransform(progress, input, pick([38, 0, 0, -38]));
  const blur = useTransform(progress, input, pick([10, 0, 0, 10]));
  const filter = useTransform(blur, (value) => `blur(${value}px)`);
  const pointerEvents = useTransform(opacity, (value) => (value > 0.5 ? "auto" : "none"));
  return (
    <motion.section className={className} aria-label={label} style={{ opacity, y, filter, pointerEvents }}>
      {children}
    </motion.section>
  );
}

function Icon({ d }: { d: string }) {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const ICONS = {
  replies: "M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z",
  reposts: "m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4m14-1v2a3 3 0 0 1-3 3H3",
  quotes: "M10 11H6a1 1 0 0 1-1-1V8a3 3 0 0 1 3-3m8 6h-4a1 1 0 0 1-1-1V8a3 3 0 0 1 3-3M5 11v2a4 4 0 0 0 4 4m5-6v2a4 4 0 0 0 4 4",
  likes: "M20.8 5.6a5.2 5.2 0 0 0-7.4 0L12 7l-1.4-1.4a5.2 5.2 0 0 0-7.4 7.4L12 21.8l8.8-8.8a5.2 5.2 0 0 0 0-7.4Z",
  views: "M3 20V10m6 10V4m6 16v-7m6 7V8",
} as const;
const METRICS = ["replies", "reposts", "quotes", "likes", "views"] as const;

const GROUPS: CaseGroup[] = ["suitcase", "laptop", "apparel", "travel"];

function CasesModal({ catalog, onClose }: { catalog: Dict["hero"]["catalog"]; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [group, setGroup] = useState<CaseGroup | "all">("all");
  const items = group === "all" ? catalog.items : catalog.items.filter((item) => item.group === group);
  const closeRefStable = useRef(onClose);
  closeRefStable.current = onClose;
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRefStable.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, []);
  return (
    <div className="tf-modal" role="presentation" onClick={onClose}>
      <div
        className="tf-modal-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tf-cases-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="tf-modal-head">
          <h2 id="tf-cases-title">{catalog.title}</h2>
          <button ref={closeRef} type="button" className="tf-modal-x" onClick={onClose}>{catalog.close}</button>
        </header>
        <div className="tf-filters" role="group" aria-label={catalog.filters}>
          <button type="button" aria-pressed={group === "all"} onClick={() => setGroup("all")}>{catalog.all}</button>
          {GROUPS.map((key) => (
            <button key={key} type="button" aria-pressed={group === key} onClick={() => setGroup(key)}>{catalog.groups[key]}</button>
          ))}
        </div>
        <ul className="tf-modal-grid">
          {items.map((item) => (
            <li key={item.url} className="tf-case">
              <header>
                <span className="tf-avatar" aria-hidden="true">{item.handle.replace("@", "").slice(0, 2).toUpperCase()}</span>
                <span>
                  <strong>{item.handle}</strong>
                  <span>{[catalog.groups[item.group], item.place].filter(Boolean).join(" · ")}</span>
                </span>
              </header>
              <p>{item.body}</p>
              <footer>
                <span>{item.stat}</span>
                <a href={item.url} target="_blank" rel="noopener noreferrer">{catalog.view}</a>
              </footer>
            </li>
          ))}
        </ul>
        <a className="tf-modal-explore" href="/campaigns">{catalog.explore}</a>
      </div>
    </div>
  );
}

/** A real public post beside the flight. The card links to the original post. */
function PostCard({ post }: { post: PostData }) {
  return (
    <a className="tf-post" href={post.url} target="_blank" rel="noopener noreferrer" aria-label={`${post.name} ${post.handle}: ${post.body}`}>
      <header>
        <span className="tf-avatar" aria-hidden="true">{post.initials}</span>
        <span className="tf-who">
          <strong>{post.name}</strong>
          <span>{post.handle}</span>
        </span>
      </header>
      <p>{post.body}</p>
      <footer aria-hidden="true">
        {METRICS.filter((key) => post[key]).map((key) => (
          <span key={key}>
            <Icon d={ICONS[key]} />
            {post[key]}
          </span>
        ))}
      </footer>
    </a>
  );
}

/** Two full-width rows that loop. The second copy makes the loop seamless. */
function Marquee({ trust }: { trust: Dict["hero"]["trust"] }) {
  return (
    <section className="tf-marquee" aria-label={`${trust.powered}. ${trust.soon}.`}>
      <div className="tf-marquee-row">
        <p className="tf-marquee-label">{trust.powered}</p>
        <div className="tf-marquee-view">
          <ul className="tf-marquee-track">
            {[0, 1].map((copy) => trust.live.map((name) => (
              <li key={`${copy}-${name}`} className={copy === 1 ? "tf-marquee-clone" : undefined}>{name}</li>
            )))}
          </ul>
        </div>
      </div>
      <div className="tf-marquee-row">
        <p className="tf-marquee-label">{trust.soon}</p>
        <div className="tf-marquee-view">
          <ul className="tf-marquee-track tf-marquee-back">
            {[0, 1].map((copy) => trust.next.map((item) => (
              <li key={`${copy}-${item.name}`} className={copy === 1 ? "tf-marquee-clone" : undefined}>
                <strong>{item.name}</strong>
                <span>{item.note}</span>
                <em>{trust.soon}</em>
              </li>
            )))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/**
 * The landing hero. In 3D mode a tall track pins a full viewport stage while a tern flies a spline into the clouds.
 * Scroll drives three beats: the invitation, the real cases, then the hub and its three steps.
 * On narrow screens, with reduced motion, or without WebGL, the same copy is stacked over a plain gradient sky.
 */
export function TernFlightHero({ t }: { t: Dict["hero"] }) {
  const [mode, fallback] = useFlightMode();
  const track = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: track, offset: ["start start", "end end"] });
  const hintOpacity = useTransform(scrollYProgress, [0, 0.08], [1, 0]);
  // The last stretch of the flight dissolves into the white page: no hard edge where the stage ends.
  const whiteout = useTransform(scrollYProgress, [0.9, 1], [0, 1]);
  const story = t.story;
  // The intro cover (IntroCover) hides the page while the scene loads. The copy waits for its "reveal"
  // so the headline animation plays when the cover lifts. A cap keeps the page usable without the cover.
  const [ready, setReady] = useState(false);
  const [casesOpen, setCasesOpen] = useState(false);
  const moreRef = useRef<HTMLButtonElement>(null);
  const casesWereOpen = useRef(false);
  useEffect(() => {
    if (casesOpen) {
      casesWereOpen.current = true;
      return;
    }
    if (casesWereOpen.current) moreRef.current?.focus();
  }, [casesOpen]);
  useEffect(() => {
    const w = window as unknown as { __tfReveal?: boolean };
    if (w.__tfReveal) setReady(true);
    const on = () => setReady(true);
    window.addEventListener("tf:reveal", on);
    const cap = window.setTimeout(on, 6000);
    return () => {
      window.removeEventListener("tf:reveal", on);
      window.clearTimeout(cap);
    };
  }, []);
  const markReady = () => {
    (window as unknown as { __tfSceneReady?: boolean }).__tfSceneReady = true;
    window.dispatchEvent(new Event("tf:scene"));
  };

  const hero = (
    <div className="tf-copy tf-hero-copy">
      <SplitText as="h1" className="tf-title" words={t.words} />
      <p className="tf-sub">{t.sub}</p>
      <div className="tf-cta">
        <a className="lp2-btn white" href="/campaigns/new">{t.start}</a>
        <a className="lp2-btn outline" href="#campaigns">{t.explore}</a>
      </div>
    </div>
  );

  const cases = (
    <>
      <div className="tf-copy tf-case-intro">
        <p className="tf-eyebrow">{story.problem.eyebrow}</p>
        <h2 className="tf-case-title">{story.problem.title}</h2>
        <p className="tf-lead">{story.problem.sub}</p>
        <button ref={moreRef} type="button" className="tf-more" onClick={() => setCasesOpen(true)}>{story.problem.more}</button>
      </div>
      <div className="tf-posts">
        {story.problem.posts.map((post) => (
          <div key={post.handle} className="tf-float">
            <TiltedCard className="tf-tilt" max={6}>
              <PostCard post={post} />
            </TiltedCard>
          </div>
        ))}
      </div>
    </>
  );

  const hub = (
    <div className="tf-hub">
      <div className="tf-copy tf-hub-copy">
        <p className="tf-eyebrow">{story.solution.eyebrow}</p>
        <h2>{story.solution.title}</h2>
        <p className="tf-lead">{story.solution.sub}</p>
        <a className="lp2-btn white" href="/campaigns/new">{story.solution.cta}</a>
      </div>
      <ol className="tf-flow">
        {story.solution.items.map((item, index) => (
          <li key={item.title}>
            <span className="tf-num" aria-hidden="true">0{index + 1}</span>
            <span>
              <strong>{item.title}</strong>
              <span>{item.body}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );

  const marquee = <Marquee trust={t.trust} />;

  if (mode !== "3d") {
    return (
      <>
      <section className="tf tf-static" data-mode={mode} ref={track} aria-label={story.sceneLabel}>
        <div className="tf-sky" aria-hidden="true" />
        <div className="tf-grain" aria-hidden="true" />
        <div className="tf-stack">
          <div className="tf-stop tf-stop-hero">{hero}</div>
          <div className="tf-stop tf-stop-cases">{cases}</div>
          <div className="tf-stop tf-stop-hub">{hub}</div>
        </div>
      </section>
      {marquee}
      {casesOpen ? <CasesModal catalog={t.catalog} onClose={() => setCasesOpen(false)} /> : null}
      </>
    );
  }

  return (
    <>
    <section className="tf tf-3d" data-mode="3d" ref={track}>
      <div className="tf-stage" data-ready={ready ? "true" : "false"}>
        <div className="tf-sky" aria-hidden="true" />
        <TernScene3D progress={scrollYProgress} onFail={() => { markReady(); fallback(); }} onReady={markReady} ariaLabel={story.sceneLabel} />
        <div className="tf-grain" aria-hidden="true" />
        <motion.div className="tf-whiteout" style={{ opacity: whiteout }} aria-hidden="true" />

        <Beat key={ready ? "in" : "wait"} progress={scrollYProgress} range={[0, 0, 0.18, 0.3]} startVisible className="tf-stop tf-stop-hero" label={t.words.join(" ")}>
          {hero}
        </Beat>
        <Beat progress={scrollYProgress} range={[0.26, 0.36, 0.52, 0.64]} className="tf-stop tf-stop-cases" label={story.problem.title}>
          {cases}
        </Beat>
        <Beat progress={scrollYProgress} range={[0.6, 0.72, 0.9, 0.98]} className="tf-stop tf-stop-hub" label={story.solution.title}>
          {hub}
        </Beat>

        <motion.div className="tf-hint" style={{ opacity: hintOpacity }} aria-hidden="true">
          <span>{story.scrollHint}</span>
          <i />
        </motion.div>
      </div>
    </section>
    {marquee}
    {casesOpen ? <CasesModal catalog={t.catalog} onClose={() => setCasesOpen(false)} /> : null}
    </>
  );
}

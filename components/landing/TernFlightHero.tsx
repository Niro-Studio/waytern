"use client";

import dynamic from "next/dynamic";
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CaseGroup } from "@/lib/i18n";
import { SplitText } from "@/components/landing/motion";
import { ModalPortal, useModalLock, usePortalReady } from "@/components/Modal";
import type { Dict } from "@/lib/i18n";

const TernScene3D = dynamic(() => import("@/components/landing/TernScene3D"), { ssr: false });

type Mode = "pending" | "3d" | "static";
type CatalogItem = Dict["hero"]["catalog"]["items"][number];

/** 3D on every screen size. The static story is only for reduced motion or a WebGL context that fails to start. */
function useFlightMode(): [Mode, () => void] {
  const reduce = useReducedMotion();
  const [mode, setMode] = useState<Mode>("pending");
  useEffect(() => {
    setMode(reduce ? "static" : "3d");
  }, [reduce]);
  const fallback = useCallback(() => setMode("static"), []);
  return [mode, fallback];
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


const GROUPS: CaseGroup[] = ["suitcase", "laptop", "apparel", "travel"];

function CasesModal({ catalog, onClose }: { catalog: Dict["hero"]["catalog"]; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [group, setGroup] = useState<CaseGroup | "all">("all");
  const items = group === "all" ? catalog.items : catalog.items.filter((item) => item.group === group);
  const closeRefStable = useRef(onClose);
  closeRefStable.current = onClose;
  const portaled = usePortalReady();
  useModalLock(true);
  useEffect(() => {
    if (!portaled) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRefStable.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [portaled]);
  return (
    <ModalPortal>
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
    </ModalPortal>
  );
}

/** One hub step. It eases in a little after the previous one as the stage scrolls into view. */
function HubStep({ index, title, body, progress }: { index: number; title: string; body: string; progress: MotionValue<number> }) {
  const reduce = useReducedMotion();
  const start = 0.62 + index * 0.045;
  const opacity = useTransform(progress, [start, start + 0.07], [0, 1]);
  const y = useTransform(progress, [start, start + 0.07], [22, 0]);
  const scale = useTransform(progress, [start, start + 0.07], [0.96, 1]);
  return (
    <motion.li className="tf-step" style={reduce ? undefined : { opacity, y, scale }}>
      <span className="tf-num" aria-hidden="true">0{index + 1}</span>
      <span>
        <strong>{title}</strong>
        <span>{body}</span>
      </span>
    </motion.li>
  );
}

/** A vertical loop of the verified posts. The second copy makes translateY(-50%) seamless. */
function CaseReel({ items, view }: { items: CatalogItem[]; view: string }) {
  const loop = [0, 1].flatMap((copy) => items.map((item) => ({ item, copy })));
  return (
    <div className="tf-reel" data-paused="true">
      <ul className="tf-reel-track">
        {loop.map(({ item, copy }) => (
          <li key={`${copy}-${item.url}`} className={copy === 1 ? "tf-reel-clone" : undefined}>
            <a className="tf-post" href={item.url} target="_blank" rel="noopener noreferrer" aria-label={`${item.handle}: ${item.body}`}>
              <header>
                <span className="tf-avatar" aria-hidden="true">{item.handle.replace("@", "").slice(0, 2).toUpperCase()}</span>
                <span className="tf-who">
                  <strong>{item.handle}</strong>
                  <span>{[item.place, item.stat].filter(Boolean).join(" · ")}</span>
                </span>
              </header>
              <p>{item.body}</p>
              <footer>
                <span>{view}</span>
              </footer>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Repeats one set until a half is wider than a desktop viewport, then mirrors that half so translateX(-50%) loops cleanly. */
function marqueeCopies<T>(items: T[], times: number): Array<{ item: T; copy: number; repeat: number }> {
  return [0, 1].flatMap((copy) => Array.from({ length: times }, (_, repeat) => items.map((item) => ({ item, copy, repeat }))).flat());
}

/** Two full-width rows. Each half is repeated so the track fills wide screens before it loops. */
function Marquee({ trust }: { trust: Dict["hero"]["trust"] }) {
  const live = marqueeCopies(trust.live, 2);
  const soon = marqueeCopies(trust.next, 2);
  return (
    <section className="tf-marquee" data-paused="true" aria-label={`${trust.powered}. ${trust.soon}.`}>
      <div className="tf-marquee-row">
        <p className="tf-marquee-label">{trust.powered}</p>
        <div className="tf-marquee-view">
          <ul className="tf-marquee-track">
            {live.map(({ item, copy, repeat }) => (
              <li key={`${copy}-${repeat}-${item}`} className={[copy === 1 ? "tf-marquee-clone" : "", repeat > 0 ? "tf-marquee-pad" : ""].filter(Boolean).join(" ") || undefined}>{item}</li>
            ))}
          </ul>
        </div>
      </div>
      <div className="tf-marquee-row">
        <p className="tf-marquee-label">{trust.soon}</p>
        <div className="tf-marquee-view">
          <ul className="tf-marquee-track tf-marquee-back">
            {soon.map(({ item, copy, repeat }) => (
              <li key={`${copy}-${repeat}-${item.name}`} className={[copy === 1 ? "tf-marquee-clone" : "", repeat > 0 ? "tf-marquee-pad" : ""].filter(Boolean).join(" ") || undefined}>
                <strong>{item.name}</strong>
                <span>{item.note}</span>
                <em>{trust.soon}</em>
              </li>
            ))}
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
  // so the headline animation plays when the cover lifts. The canvas can show as soon as the scene has drawn.
  const [ready, setReady] = useState(false);
  const [sceneDrawn, setSceneDrawn] = useState(false);
  const [sceneMounted, setSceneMounted] = useState(false);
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
    return () => {
      window.removeEventListener("tf:reveal", on);
    };
  }, []);
  useEffect(() => {
    let idle = 0;
    const raf = window.requestAnimationFrame(() => {
      const start = () => setSceneMounted(true);
      if (window.requestIdleCallback) idle = window.requestIdleCallback(start, { timeout: 240 });
      else idle = window.setTimeout(start, 16);
    });
    return () => {
      window.cancelAnimationFrame(raf);
      if (window.cancelIdleCallback && idle) window.cancelIdleCallback(idle);
      else if (idle) window.clearTimeout(idle);
    };
  }, []);
  useEffect(() => {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>(".tf-marquee, .tf-stage"));
    const sync = (node: HTMLElement, on: boolean) => {
      node.dataset.paused = on && document.visibilityState === "visible" ? "false" : "true";
    };
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) sync(entry.target as HTMLElement, entry.isIntersecting);
    }, { rootMargin: "80px" });
    nodes.forEach((node) => io.observe(node));
    const onVis = () => {
      if (document.visibilityState !== "visible") nodes.forEach((node) => { node.dataset.paused = "true"; });
      else nodes.forEach((node) => {
        const rect = node.getBoundingClientRect();
        sync(node, rect.bottom > 0 && rect.top < window.innerHeight);
      });
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [mode]);
  useMotionValueEvent(scrollYProgress, "change", (value) => {
    const reel = track.current?.querySelector<HTMLElement>(".tf-reel");
    if (!reel) return;
    const stagePaused = track.current?.querySelector(".tf-stage")?.getAttribute("data-paused") === "true";
    reel.dataset.paused = !stagePaused && value > 0.22 && value < 0.68 ? "false" : "true";
  });
  const markReady = () => {
    (window as unknown as { __tfSceneReady?: boolean }).__tfSceneReady = true;
    window.dispatchEvent(new Event("tf:scene"));
    setSceneDrawn(true);
  };
  useEffect(() => {
    if (mode === "static") markReady();
  }, [mode]);
  useEffect(() => {
    if (mode !== "3d") return;
    const cap = window.setTimeout(() => {
      if ((window as unknown as { __tfSceneReady?: boolean }).__tfSceneReady) return;
      markReady();
      fallback();
    }, 8000);
    return () => window.clearTimeout(cap);
  }, [fallback, mode]);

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
      </div>
      <div className="tf-case-col">
        <CaseReel items={t.catalog.items} view={t.catalog.view} />
        <div className="tf-posts">
          {story.problem.posts.map((post) => (
            <a key={post.handle} className="tf-post" href={post.url} target="_blank" rel="noopener noreferrer" aria-label={`${post.name} ${post.handle}: ${post.body}`}>
              <header>
                <span className="tf-avatar" aria-hidden="true">{post.initials}</span>
                <span className="tf-who">
                  <strong>{post.name}</strong>
                  <span>{post.handle}</span>
                </span>
              </header>
              <p>{post.body}</p>
            </a>
          ))}
        </div>
        <button ref={moreRef} type="button" className="tf-more" onClick={() => setCasesOpen(true)}>{story.problem.more}</button>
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
          <HubStep key={item.title} index={index} title={item.title} body={item.body} progress={scrollYProgress} />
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
      <div className="tf-stage" data-ready={ready ? "true" : "false"} data-scene={sceneDrawn ? "drawn" : "loading"}>
        <div className="tf-sky" aria-hidden="true" />
        {sceneMounted ? <TernScene3D progress={scrollYProgress} onFail={() => { markReady(); fallback(); }} onReady={markReady} ariaLabel={story.sceneLabel} /> : null}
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

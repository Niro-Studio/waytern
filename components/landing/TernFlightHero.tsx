"use client";

import dynamic from "next/dynamic";
import { motion, useMotionValue, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { CountUp, SplitText, TiltedCard } from "@/components/landing/motion";
import type { Dict } from "@/lib/i18n";

const TernScene3D = dynamic(() => import("@/components/landing/TernScene3D"), { ssr: false });

type Mode = "pending" | "3d" | "static";

/** 3D only on screens that can carry it, with motion allowed. Anything else gets the static story. */
function useFlightMode(): [Mode, () => void] {
  const reduce = useReducedMotion();
  const [mode, setMode] = useState<Mode>("pending");
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 640px)").matches;
    setMode(!reduce && wide ? "3d" : "static");
  }, [reduce]);
  return [mode, () => setMode("static")];
}

/** Fades and lifts one stop of the story in and out as the scroll progress crosses its range. */
function Stop({
  progress,
  fade,
  className,
  label,
  children,
}: {
  progress: MotionValue<number> | null;
  /** [fade in start, fade in end, fade out start, fade out end]. Use 0 / 1 at the edges to stay visible. */
  fade: [number, number, number, number];
  className: string;
  label?: string;
  children: React.ReactNode;
}) {
  const fallback = useMotionValue(0);
  const source = progress ?? fallback;
  const [a, b, c, d] = fade;
  const opacity = useTransform(source, [a, b, c, d], [a <= 0 ? 1 : 0, 1, 1, d >= 1 ? 1 : 0]);
  const y = useTransform(source, [a, b, c, d], [a <= 0 ? 0 : 56, 0, 0, d >= 1 ? 0 : -56]);
  const pointerEvents = useTransform(source, (value) => (value >= b - 0.04 && value <= c + 0.04 ? "auto" : "none"));
  if (!progress) {
    return (
      <section className={`${className} tf-static`} aria-label={label}>
        {children}
      </section>
    );
  }
  return (
    <motion.section className={className} aria-label={label} style={{ opacity, y, pointerEvents }}>
      {children}
    </motion.section>
  );
}

function Post({ post }: { post: Dict["story"]["problem"]["posts"][number] }) {
  return (
    <TiltedCard className="tf-post">
      <header>
        <span className="tf-avatar" aria-hidden="true">{post.initials}</span>
        <span className="tf-who">
          <b>{post.name}</b>
          <span>{post.handle} · {post.time}</span>
        </span>
        <span className="tf-x" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="16" height="16"><path fill="currentColor" d="M17.8 3h3.1l-6.8 7.7L22 21h-6.2l-4.9-6.3L5.3 21H2.2l7.3-8.3L2 3h6.4l4.4 5.8L17.8 3Zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5Z" /></svg>
        </span>
      </header>
      <p>{post.body}</p>
      <footer aria-hidden="true">
        <span><svg viewBox="0 0 24 24" width="14" height="14"><path fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" d="M4 5h16v11H9l-5 4V5Z" /></svg>{post.replies}</span>
        <span><svg viewBox="0 0 24 24" width="14" height="14"><path fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" d="M17 3l4 4-4 4M21 7H8a4 4 0 0 0-4 4M7 21l-4-4 4-4M3 17h13a4 4 0 0 0 4-4" /></svg>{post.reposts}</span>
        <span><svg viewBox="0 0 24 24" width="14" height="14"><path fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" /></svg>{post.likes}</span>
      </footer>
    </TiltedCard>
  );
}

/**
 * The landing story in three scroll stops: intro, the problem, the solution.
 * With 3D on, a tall track holds a sticky stage where a WebGL tern flies through clouds as you scroll.
 * Without it (reduced motion, small screens, no WebGL) the same three stops stack as plain sections.
 */
export function TernFlightHero({ t, lang }: { t: Dict; lang: string }) {
  const [mode, fallback] = useFlightMode();
  const track = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: track, offset: ["start start", "end end"] });
  const live = mode === "3d" ? scrollYProgress : null;
  const { hero, story } = t;

  return (
    <div className={`tf tf-${mode === "3d" ? "3d" : "flat"}`} ref={track} data-lang={lang}>
      <div className="tf-stage">
        <div className="tf-sky" aria-hidden="true" />
        {mode === "3d" ? <TernScene3D progress={scrollYProgress} onFail={fallback} ariaLabel={story.sceneLabel} /> : null}

        <Stop progress={live} fade={[0, 0, 0.2, 0.3]} className="tf-stop tf-intro">
          <div className="tf-copy">
            <h1 id="hero-title" className="tf-title">
              <SplitText words={hero.words} />
            </h1>
            <p className="tf-sub">{hero.sub}</p>
            <div className="tf-ctas">
              <a className="tf-btn primary" href="/campaigns/new">{hero.start}</a>
              <a className="tf-btn ghost" href="#campaigns">{hero.explore}</a>
            </div>
          </div>
          {mode === "3d" ? <span className="tf-hint" aria-hidden="true">{story.scrollHint}<i /></span> : <img className="tf-flat-tern" src="/brand/isotipo-gradient.png" alt="" width={147} height={121} />}
        </Stop>

        <Stop progress={live} fade={[0.28, 0.38, 0.6, 0.7]} className="tf-stop tf-problem" label={story.problem.eyebrow}>
          <div className="tf-head">
            <p className="tf-eyebrow">{story.problem.eyebrow}</p>
            <h2>{story.problem.title}</h2>
            <p className="tf-lead">{story.problem.sub}</p>
          </div>
          <div className="tf-posts">
            {story.problem.posts.map((post, index) => (
              <div className="tf-float" key={post.handle} style={{ animationDelay: `${index * -1.3}s` }}>
                <Post post={post} />
              </div>
            ))}
          </div>
          <p className="tf-missing"><span aria-hidden="true" />{story.problem.missing}</p>
        </Stop>

        <Stop progress={live} fade={[0.68, 0.8, 1, 1]} className="tf-stop tf-solution" label={story.solution.eyebrow}>
          <div className="tf-copy">
            <p className="tf-eyebrow">{story.solution.eyebrow}</p>
            <h2>{story.solution.title}</h2>
            <p className="tf-lead">{story.solution.sub}</p>
            <ul className="tf-points">
              {story.solution.items.map((item, index) => (
                <li key={item.title}>
                  <span className="tf-num" aria-hidden="true">0{index + 1}</span>
                  <div>
                    <b>{item.title}</b>
                    <p>{item.body}</p>
                  </div>
                </li>
              ))}
            </ul>
            <dl className="tf-stats">
              {story.solution.stats.map((stat) => (
                <div key={stat.label}>
                  <dt><CountUp value={stat.value} /></dt>
                  <dd>{stat.label}</dd>
                </div>
              ))}
            </dl>
            <a className="tf-btn primary" href="#campaigns">{story.solution.cta}</a>
          </div>
        </Stop>
      </div>
    </div>
  );
}

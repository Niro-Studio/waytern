"use client";

import { animate, motion, useInView, useMotionValue, useReducedMotion, useSpring, useTransform, type Variants } from "framer-motion";
import { useEffect, useRef } from "react";

export const itemVariants: Variants = {
  hidden: { opacity: 0, y: 24 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] } },
};

const listVariants: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.09 } } };

/** Fades and lifts one block into view. Transform and opacity only. */
export function Reveal({ children, className, delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -10% 0px" }}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

/** A list whose direct motion children (use itemVariants) stagger in. */
export function StaggerList({ children, className }: { children: React.ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.ul
      className={className}
      variants={listVariants}
      initial={reduce ? "show" : "hidden"}
      whileInView="show"
      viewport={{ once: true, margin: "0px 0px -10% 0px" }}
    >
      {children}
    </motion.ul>
  );
}

/** Counts up to `value` when scrolled into view. Writes to the DOM node directly (no re-renders). */
export function CountUp({ value, prefix = "", suffix = "", locale = "en-US", decimals = 0 }: { value: number; prefix?: string; suffix?: string; locale?: string; decimals?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  useEffect(() => {
    const node = ref.current;
    if (!node || !inView || reduce) return;
    const fmt = (n: number) => n.toLocaleString(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    const controls = animate(0, value, {
      duration: 1.4,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        node.textContent = `${prefix}${fmt(latest)}${suffix}`;
      },
    });
    return () => controls.stop();
  }, [inView, reduce, value, prefix, suffix, locale, decimals]);
  return (
    <span ref={ref}>
      {prefix}
      {value.toLocaleString(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
      {suffix}
    </span>
  );
}

/**
 * Word-by-word headline reveal (SplitText style). Each word rises and un-blurs in turn.
 * The full sentence stays in aria-label, the animated words are hidden from screen readers.
 */
export function SplitText({
  words,
  className,
  wordClassName = "split-word",
  delay = 0.1,
  stagger = 0.07,
  as: Tag = "span",
}: {
  words: string[];
  className?: string;
  wordClassName?: string;
  delay?: number;
  stagger?: number;
  as?: "span" | "h1" | "h2" | "p";
}) {
  const reduce = useReducedMotion();
  const Component = Tag;
  return (
    <Component className={className} aria-label={words.join(" ")}>
      {words.map((word, index) => (
        <motion.span
          key={`${word}-${index}`}
          aria-hidden="true"
          className={wordClassName}
          style={{ display: "inline-block", marginRight: "0.24em", willChange: "transform, opacity" }}
          initial={reduce ? false : { opacity: 0, y: 28, filter: "blur(10px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.7, delay: delay + index * stagger, ease: [0.22, 1, 0.36, 1] }}
        >
          {word}
        </motion.span>
      ))}
    </Component>
  );
}

/**
 * A card that tilts toward the pointer in 3D (TiltedCard style). Mouse only, and off for reduced motion.
 * Springs drive transform only, so it never triggers layout.
 */
export function TiltedCard({ children, className, max = 9 }: { children: React.ReactNode; className?: string; max?: number }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const spring = { stiffness: 220, damping: 20, mass: 0.5 };
  const rotateY = useSpring(useTransform(px, [-0.5, 0.5], [-max, max]), spring);
  const rotateX = useSpring(useTransform(py, [-0.5, 0.5], [max, -max]), spring);
  const scale = useSpring(1, spring);
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <div className="tilt-scene" style={{ perspective: 900 }}>
      <motion.div
        ref={ref}
        className={className}
        style={{ rotateX, rotateY, scale, transformStyle: "preserve-3d" }}
        onPointerMove={(event) => {
          if (event.pointerType !== "mouse" || !ref.current) return;
          const rect = ref.current.getBoundingClientRect();
          px.set((event.clientX - rect.left) / rect.width - 0.5);
          py.set((event.clientY - rect.top) / rect.height - 0.5);
          scale.set(1.025);
        }}
        onPointerLeave={() => {
          px.set(0);
          py.set(0);
          scale.set(1);
        }}
      >
        {children}
      </motion.div>
    </div>
  );
}

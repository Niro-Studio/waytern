"use client";

import { useEffect, useRef } from "react";

const GAP = 14;
const RADIUS = 140;

/**
 * Halftone layer over the hero illustration. Dots inside a soft radius around the
 * pointer grow and glow warm (#F6E9E0 / #FD7118) with a ripple that travels outward,
 * eased so it feels fluid. It never blocks clicks (pointer-events: none on the canvas,
 * events come from the hero). The loop runs only while the hero is visible and something
 * moves. With reduced motion nothing is drawn at rest.
 */
export function HeroCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !host || !ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0;
    let h = 0;
    let raf = 0;
    let visible = true;
    const target = { x: -9999, y: -9999, on: 0 };
    const cur = { x: -9999, y: -9999, on: 0 };

    const draw = (time = 0) => {
      ctx.clearRect(0, 0, w, h);
      if (cur.on < 0.01) return;
      for (let y = GAP / 2; y < h; y += GAP) {
        for (let x = GAP / 2; x < w; x += GAP) {
          const dx = x - cur.x;
          const dy = y - cur.y;
          const d = Math.hypot(dx, dy);
          if (d >= RADIUS) continue;
          const falloff = 1 - d / RADIUS;
          const wave = 0.5 + 0.5 * Math.sin(d * 0.09 - time * 0.004);
          const t = falloff * falloff * (0.55 + 0.45 * wave) * cur.on;
          ctx.fillStyle = d < RADIUS * 0.45 ? `rgba(246,233,224,${0.15 + t * 0.7})` : `rgba(253,113,24,${0.12 + t * 0.7})`;
          ctx.beginPath();
          ctx.arc(x, y, 0.6 + t * 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const tick = () => {
      raf = 0;
      cur.x += (target.x - cur.x) * 0.14;
      cur.y += (target.y - cur.y) * 0.14;
      cur.on += (target.on - cur.on) * 0.1;
      draw(performance.now());
      const settled = target.on === 0 && cur.on < 0.01;
      if (!settled && visible) raf = requestAnimationFrame(tick);
    };
    const wake = () => {
      if (!raf && visible) raf = requestAnimationFrame(tick);
    };

    const resize = () => {
      const rect = host.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = rect.width;
      h = rect.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    };

    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();
    if (reduce) return () => observer.disconnect();

    const place = (event: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      target.x = event.clientX - rect.left;
      target.y = event.clientY - rect.top;
      if (cur.on < 0.01) {
        cur.x = target.x;
        cur.y = target.y;
      }
    };
    const onMove = (event: PointerEvent) => {
      place(event);
      target.on = 1;
      wake();
    };
    const onDown = (event: PointerEvent) => {
      place(event);
      target.on = 1;
      wake();
    };
    const onOff = () => {
      target.on = 0;
      wake();
    };

    host.addEventListener("pointermove", onMove, { passive: true });
    host.addEventListener("pointerdown", onDown, { passive: true });
    host.addEventListener("pointerleave", onOff);
    host.addEventListener("pointercancel", onOff);
    host.addEventListener("pointerup", (event) => {
      if (event.pointerType !== "mouse") window.setTimeout(onOff, 600);
    });

    const io = new IntersectionObserver((entries) => {
      visible = entries[0]?.isIntersecting ?? true;
      if (visible) wake();
    });
    io.observe(host);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      io.disconnect();
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointerleave", onOff);
      host.removeEventListener("pointercancel", onOff);
    };
  }, []);

  return <canvas ref={ref} className="lp2-canvas" aria-hidden="true" />;
}

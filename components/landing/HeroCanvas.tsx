"use client";

import { useEffect, useRef } from "react";

const GAP = 26;
const RADIUS = 150;

/**
 * Interactive dot grid. Dots near the pointer (mouse or touch) are pushed away
 * and lit, and a soft glow follows the pointer with easing. The loop only runs
 * while the hero is visible and something is moving. With reduced motion the
 * grid is drawn once, static.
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

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      if (cur.on > 0.01) {
        const g = ctx.createRadialGradient(cur.x, cur.y, 0, cur.x, cur.y, 300);
        g.addColorStop(0, `rgba(255,255,255,${0.34 * cur.on})`);
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
      for (let y = GAP / 2; y < h; y += GAP) {
        for (let x = GAP / 2; x < w; x += GAP) {
          let px = x;
          let py = y;
          let alpha = 0.24;
          let radius = 1.2;
          if (cur.on > 0.01) {
            const dx = x - cur.x;
            const dy = y - cur.y;
            const d = Math.hypot(dx, dy);
            if (d < RADIUS && d > 0.1) {
              const t = (1 - d / RADIUS) * cur.on;
              const push = t * t * 18;
              px += (dx / d) * push;
              py += (dy / d) * push;
              alpha = 0.24 + t * 0.7;
              radius = 1.2 + t * 1.8;
            }
          }
          ctx.fillStyle = `rgba(255,255,255,${alpha})`;
          ctx.beginPath();
          ctx.arc(px, py, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const tick = () => {
      raf = 0;
      cur.x += (target.x - cur.x) * 0.14;
      cur.y += (target.y - cur.y) * 0.14;
      cur.on += (target.on - cur.on) * 0.1;
      draw();
      const settled = Math.abs(target.x - cur.x) < 0.5 && Math.abs(target.y - cur.y) < 0.5 && Math.abs(target.on - cur.on) < 0.01;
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

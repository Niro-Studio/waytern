"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { MotionValue } from "framer-motion";

const PENN = new THREE.Color("#0A1047");
const MARIAN = new THREE.Color("#303880");
const LINEN = new THREE.Color("#F6E9E0");
const SANDY = new THREE.Color("#FFA364");
const PUMPKIN = new THREE.Color("#FD7118");

type SkyKey = { p: number; zenith: THREE.Color; mid: THREE.Color; horizon: THREE.Color; sun: number };

const mix = (a: THREE.Color, b: THREE.Color, t: number) => a.clone().lerp(b, t);

/** Deep blue morning at the start, golden hour at the end. Palette colors only. */
const SKY: SkyKey[] = [
  // Beat 1: deep Penn to Marian Blue, only a faint warm line at the horizon.
  { p: 0, zenith: PENN.clone(), mid: mix(PENN, MARIAN, 0.5), horizon: mix(MARIAN, LINEN, 0.14), sun: 0.1 },
  // Beat 2: the sunrise starts to climb.
  { p: 0.5, zenith: mix(PENN, MARIAN, 0.8), mid: mix(MARIAN, SANDY, 0.2), horizon: mix(SANDY, LINEN, 0.3), sun: 0.6 },
  // Beat 3: Marian above, Sandy Brown and Pumpkin low, a Linen glow at the horizon.
  { p: 1, zenith: MARIAN.clone(), mid: mix(MARIAN, SANDY, 0.36), horizon: mix(PUMPKIN, LINEN, 0.3), sun: 1 },
];

function skyAt(progress: number, out: { zenith: THREE.Color; mid: THREE.Color; horizon: THREE.Color; sun: number }) {
  const p = THREE.MathUtils.clamp(progress, 0, 1);
  let i = 0;
  while (i < SKY.length - 2 && p > SKY[i + 1]!.p) i += 1;
  const a = SKY[i]!;
  const b = SKY[i + 1]!;
  const t = THREE.MathUtils.smoothstep(p, a.p, b.p);
  out.zenith.lerpColors(a.zenith, b.zenith, t);
  out.mid.lerpColors(a.mid, b.mid, t);
  out.horizon.lerpColors(a.horizon, b.horizon, t);
  out.sun = THREE.MathUtils.lerp(a.sun, b.sun, t);
}

/** Deterministic pseudo random so the sky is the same on every load. */
function rng(seed: number) {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

type SceneQuality = {
  low: boolean;
  dprCap: number;
  cloudCount: number;
  fullLayers: boolean;
  latheSegs: number;
  beakSegs: number;
  wingU: number;
  wingHalf: number;
  fps: number;
  bakeSize: number;
  skyBake: number;
  normalEvery: number;
  featherBake: number;
  wingBakeW: number;
  wingBakeH: number;
  tailBake: number;
  envSize: number;
};

/** Step quality down on modest CPUs, phones, and low memory so the first frames stay smooth. */
function detectSceneQuality(): SceneQuality {
  const cores = navigator.hardwareConcurrency || 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const narrow = window.innerWidth < 768;
  const weak = cores <= 2 || memory <= 2;
  const low = weak || cores <= 4 || memory <= 4 || narrow;
  return {
    low,
    dprCap: weak ? 1.5 : 2,
    cloudCount: narrow ? 16 : low ? 22 : 34,
    fullLayers: !low,
    latheSegs: weak ? 32 : 48,
    beakSegs: weak ? 16 : 32,
    wingU: weak ? 32 : 44,
    wingHalf: weak ? 10 : 12,
    fps: low ? 30 : 60,
    bakeSize: low ? 96 : 128,
    skyBake: low ? 256 : 384,
    normalEvery: low ? 2 : 1,
    featherBake: weak ? 512 : 1024,
    wingBakeW: 1024,
    wingBakeH: 512,
    tailBake: weak ? 256 : 512,
    envSize: low ? 64 : 128,
  };
}

function glslHash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function glslNoise(x: number, y: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let fx = x - ix;
  let fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = glslHash(ix, iy);
  const b = glslHash(ix + 1, iy);
  const c = glslHash(ix, iy + 1);
  const d = glslHash(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

function fbmCloud(x: number, y: number, seed: number) {
  let v = 0;
  let a = 0.55;
  let px = x;
  let py = y;
  for (let i = 0; i < 5; i += 1) {
    v += a * glslNoise(px, py);
    px = px * 2.05 + seed;
    py = py * 2.05 + 1.7;
    a *= 0.5;
  }
  return v;
}

function fbmSky(x: number, y: number) {
  let v = 0;
  let a = 0.5;
  let px = x;
  let py = y;
  for (let i = 0; i < 5; i += 1) {
    v += a * glslNoise(px, py);
    px = px * 2.03 + 17.1;
    py = py * 2.03 + 9.2;
    a *= 0.5;
  }
  return v;
}

const CLOUD_ATLAS_COLS = 4;
const CLOUD_ATLAS_ROWS = 2;
const CLOUD_VARIANTS = CLOUD_ATLAS_COLS * CLOUD_ATLAS_ROWS;

function smoothstepJs(edge0: number, edge1: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Bake the 5-octave cloud FBM once so every later frame is a texture sample. */
function bakeCloudAtlas(size: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = size * CLOUD_ATLAS_COLS;
  canvas.height = size * CLOUD_ATLAS_ROWS;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("2d");
  const image = ctx.createImageData(canvas.width, canvas.height);
  const data = image.data;
  for (let variant = 0; variant < CLOUD_VARIANTS; variant += 1) {
    const seed = variant * 2.37 + 0.4;
    const ox = (variant % CLOUD_ATLAS_COLS) * size;
    const oy = Math.floor(variant / CLOUD_ATLAS_COLS) * size;
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const u = (x + 0.5) / size;
        const v = (y + 0.5) / size;
        const px = u * 2 - 1;
        const py = v * 2 - 1;
        const r = Math.hypot(px, py);
        const n = fbmCloud(px * 1.7 + seed, py * 1.7 + seed, seed);
        const n2 = fbmCloud(px * 3.1 - n, py * 3.1 - n, seed);
        const body = smoothstepJs(1, 0.12, r);
        const puff = smoothstepJs(0.38, 0.74, n * 0.62 + n2 * 0.38);
        const light = Math.min(1, Math.max(0, 0.42 + 0.5 * py + 0.22 * n));
        const rim = smoothstepJs(0.25, 0.88, r) * puff;
        const i = ((oy + y) * canvas.width + (ox + x)) * 4;
        data[i] = Math.round(light * 255);
        data[i + 1] = Math.round(rim * 255);
        data[i + 2] = Math.round(puff * 255);
        data[i + 3] = Math.round(body * puff * 255);
      }
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

/** Bake the sky FBM into a compact map sampled by direction, so wisps stay soft without per-pixel octaves. */
function bakeSkyNoise(size: number): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const span = 12;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const qx = ((x + 0.5) / size - 0.5) * span;
      const qy = ((y + 0.5) / size - 0.5) * span;
      const wisp = fbmSky(qx * 0.9, qy * 2.6);
      const mottling = fbmSky(qx * 1.4 + 4, qy * 1.4 + 4);
      const i = (y * size + x) * 4;
      data[i] = Math.round(Math.min(1, Math.max(0, wisp)) * 255);
      data[i + 1] = Math.round(Math.min(1, Math.max(0, mottling)) * 255);
      data[i + 2] = 0;
      data[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.colorSpace = THREE.NoColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

const PEARL = new THREE.Color("#F3F0EA");
const SILVER = new THREE.Color("#9AA6B0");
const MANTLE = new THREE.Color("#7E8B96");
const CROWN = new THREE.Color("#14161C");
const CHARCOAL = new THREE.Color("#2A3038");
const CORAL = new THREE.Color("#E24A32");
const BEAK_TIP = new THREE.Color("#3A221C");

type FeatherMaps = {
  albedo: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
};

function makeCanvasTexture(canvas: HTMLCanvasElement, srgb: boolean, wrapS: THREE.Wrapping, anisotropy: number): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = wrapS;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.flipY = false;
  texture.needsUpdate = true;
  return texture;
}

function writeNormalMap(height: Float32Array, width: number, heightPx: number, strength: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = heightPx;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("2d");
  const image = ctx.createImageData(width, heightPx);
  const data = image.data;
  const at = (x: number, y: number) => {
    const sx = x < 0 ? width + x : x >= width ? x - width : x;
    const sy = y < 0 ? 0 : y >= heightPx ? heightPx - 1 : y;
    return height[sy * width + sx]!;
  };
  for (let y = 0; y < heightPx; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const i = (y * width + x) * 4;
      data[i] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function fillCanvas(width: number, height: number, paint: (x: number, y: number, i: number, data: Uint8ClampedArray) => void): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("2d");
  const image = ctx.createImageData(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) paint(x, y, (y * width + x) * 4, image.data);
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** Overlapping covert or contour feather: rachis down the shaft, barbs fanning to each vane. */
function featherSample(u: number, v: number, rows: number, cols: number, stagger: number) {
  const rowF = v * rows;
  const row = Math.floor(rowF);
  const fv = rowF - row;
  const colF = u * cols + (row % 2) * stagger;
  const fu = colF - Math.floor(colF);
  const cx = fu - 0.5;
  const vane = smoothstepJs(0.52, 0.1, Math.abs(cx));
  const tip = smoothstepJs(0.0, 0.22, fv) * smoothstepJs(1.08, 0.58, fv);
  const mask = vane * tip;
  const rachis = Math.exp(-cx * cx * 48) * mask;
  const barb = (0.5 + 0.5 * Math.sin((cx * 14 + fv * 3.4) * Math.PI * 2)) * mask;
  const overlap = smoothstepJs(0, 0.26, fv) * mask;
  return { mask, rachis, barb, overlap, fv, cx };
}

function mixRgb(out: THREE.Color, a: THREE.Color, b: THREE.Color, t: number) {
  out.copy(a).lerp(b, THREE.MathUtils.clamp(t, 0, 1));
}

/** Bake body plumage once: pearl underside, silver mantle, matte black cap, fine barb relief. */
function bakeBodyFeathers(size: number, anisotropy: number): FeatherMaps {
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const tint = new THREE.Color();
  const albedo = fillCanvas(size, size, (x, y, i, data) => {
    const u = (x + 0.5) / size;
    const v = (y + 0.5) / size;
    const dorsal = Math.cos(u * Math.PI * 2) * 0.5 + 0.5;
    const feather = featherSample(u, v, 12, 10, 0.5);
    const n = glslNoise(u * 14, v * 14);
    mixRgb(tint, PEARL, SILVER, THREE.MathUtils.smoothstep(dorsal, 0.38, 0.72) * THREE.MathUtils.smoothstep(v, 0.16, 0.5));
    tint.lerp(MANTLE, THREE.MathUtils.smoothstep(dorsal, 0.5, 0.9) * THREE.MathUtils.smoothstep(v, 0.26, 0.64) * 0.72);
    const cap = THREE.MathUtils.smoothstep(v, 0.74, 0.84) * THREE.MathUtils.smoothstep(dorsal, 0.12, 0.48);
    tint.lerp(CROWN, Math.min(1, cap * 1.35));
    const throat = (1 - THREE.MathUtils.smoothstep(dorsal, 0.18, 0.52)) * THREE.MathUtils.smoothstep(v, 0.58, 0.76);
    tint.lerp(PEARL, throat * 0.7);
    tint.offsetHSL(0, 0, (n - 0.5) * 0.018 + feather.rachis * 0.045 - feather.barb * 0.028 - (1 - feather.mask) * 0.022);
    data[i] = Math.round(THREE.MathUtils.clamp(tint.r, 0, 1) * 255);
    data[i + 1] = Math.round(THREE.MathUtils.clamp(tint.g, 0, 1) * 255);
    data[i + 2] = Math.round(THREE.MathUtils.clamp(tint.b, 0, 1) * 255);
    data[i + 3] = 255;
    const idx = y * size + x;
    height[idx] = 0.28 + feather.overlap * 0.28 + feather.rachis * 0.22 + feather.barb * 0.08;
    rough[idx] = THREE.MathUtils.lerp(0.91, 0.8, feather.rachis) - cap * 0.03;
  });
  const roughness = fillCanvas(size, size, (x, y, i, data) => {
    const value = Math.round(THREE.MathUtils.clamp(rough[y * size + x]!, 0.78, 0.92) * 255);
    data[i] = value;
    data[i + 1] = value;
    data[i + 2] = value;
    data[i + 3] = 255;
  });
  return {
    albedo: makeCanvasTexture(albedo, true, THREE.RepeatWrapping, anisotropy),
    normal: makeCanvasTexture(writeNormalMap(height, size, size, 4.6), false, THREE.RepeatWrapping, anisotropy),
    roughness: makeCanvasTexture(roughness, false, THREE.RepeatWrapping, anisotropy),
  };
}

/** Bake wing plumage once: silver coverts, satin primaries, charcoal tips with visible rachis. */
function bakeWingFeathers(width: number, heightPx: number, anisotropy: number): FeatherMaps {
  const height = new Float32Array(width * heightPx);
  const rough = new Float32Array(width * heightPx);
  const tint = new THREE.Color();
  const albedo = fillCanvas(width, heightPx, (x, y, i, data) => {
    const u = (x + 0.5) / width;
    const v = (y + 0.5) / heightPx;
    const chord = v < 0.5 ? v * 2 : (v - 0.5) * 2;
    const primary = THREE.MathUtils.smoothstep(u, 0.5, 0.76);
    const covert = featherSample(u * 1.15, chord, 7, 11, 0.5);
    const flight = featherSample(u, chord * 0.92, 8, 1.05, 0);
    const feather = primary > 0.35 ? flight : covert;
    const n = glslNoise(u * 10 + 3, chord * 8);
    mixRgb(tint, PEARL, SILVER, 0.42 + THREE.MathUtils.smoothstep(u, 0.1, 0.48) * 0.28);
    tint.lerp(MANTLE, THREE.MathUtils.smoothstep(u, 0.18, 0.55) * 0.22);
    tint.lerp(PEARL, (1 - THREE.MathUtils.smoothstep(chord, 0.04, 0.26)) * 0.4);
    tint.lerp(CHARCOAL, THREE.MathUtils.smoothstep(u, 0.8, 0.99) * THREE.MathUtils.smoothstep(chord, 0.22, 0.78));
    tint.lerp(SANDY, (1 - primary) * 0.06 * n);
    tint.offsetHSL(0.015 * primary, 0, feather.rachis * 0.07 - feather.barb * 0.04 - (1 - feather.mask) * 0.045 + (n - 0.5) * 0.012);
    data[i] = Math.round(THREE.MathUtils.clamp(tint.r, 0, 1) * 255);
    data[i + 1] = Math.round(THREE.MathUtils.clamp(tint.g, 0, 1) * 255);
    data[i + 2] = Math.round(THREE.MathUtils.clamp(tint.b, 0, 1) * 255);
    data[i + 3] = 255;
    const idx = y * width + x;
    height[idx] = 0.22 + feather.overlap * 0.3 + feather.rachis * (0.22 + primary * 0.14) + feather.barb * 0.1;
    rough[idx] = THREE.MathUtils.lerp(0.87, 0.73, primary) - feather.rachis * 0.03;
  });
  const roughness = fillCanvas(width, heightPx, (x, y, i, data) => {
    const value = Math.round(THREE.MathUtils.clamp(rough[y * width + x]!, 0.7, 0.92) * 255);
    data[i] = value;
    data[i + 1] = value;
    data[i + 2] = value;
    data[i + 3] = 255;
  });
  return {
    albedo: makeCanvasTexture(albedo, true, THREE.ClampToEdgeWrapping, anisotropy),
    normal: makeCanvasTexture(writeNormalMap(height, width, heightPx, 5.2), false, THREE.ClampToEdgeWrapping, anisotropy),
    roughness: makeCanvasTexture(roughness, false, THREE.ClampToEdgeWrapping, anisotropy),
  };
}

/** Bake the forked tail once: pale inner vanes, silver outer streamers, fine shaft grooves. */
function bakeTailFeathers(size: number, anisotropy: number): FeatherMaps {
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const tint = new THREE.Color();
  const albedo = fillCanvas(size, size, (x, y, i, data) => {
    const u = (x + 0.5) / size;
    const v = (y + 0.5) / size;
    const feather = featherSample(u, v, 8, 4, 0.2);
    mixRgb(tint, PEARL, SILVER, THREE.MathUtils.smoothstep(v, 0.15, 0.7));
    tint.lerp(CHARCOAL, THREE.MathUtils.smoothstep(v, 0.72, 1) * 0.35);
    tint.offsetHSL(0, 0, feather.rachis * 0.04 - feather.barb * 0.025);
    data[i] = Math.round(THREE.MathUtils.clamp(tint.r, 0, 1) * 255);
    data[i + 1] = Math.round(THREE.MathUtils.clamp(tint.g, 0, 1) * 255);
    data[i + 2] = Math.round(THREE.MathUtils.clamp(tint.b, 0, 1) * 255);
    data[i + 3] = 255;
    const idx = y * size + x;
    height[idx] = 0.28 + feather.overlap * 0.22 + feather.rachis * 0.18 + feather.barb * 0.06;
    rough[idx] = 0.84 - feather.rachis * 0.04;
  });
  const roughness = fillCanvas(size, size, (x, y, i, data) => {
    const value = Math.round(THREE.MathUtils.clamp(rough[y * size + x]!, 0.78, 0.92) * 255);
    data[i] = value;
    data[i + 1] = value;
    data[i + 2] = value;
    data[i + 3] = 255;
  });
  return {
    albedo: makeCanvasTexture(albedo, true, THREE.RepeatWrapping, anisotropy),
    normal: makeCanvasTexture(writeNormalMap(height, size, size, 3.4), false, THREE.RepeatWrapping, anisotropy),
    roughness: makeCanvasTexture(roughness, false, THREE.RepeatWrapping, anisotropy),
  };
}

function disposeMaps(maps: FeatherMaps) {
  maps.albedo.dispose();
  maps.normal.dispose();
  maps.roughness.dispose();
}

/** The winding flight spline. The flight goes forward into depth (-z) and weaves left and right. */
function buildPath(): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3(
    [
      [0, 0, 0],
      [4, 1.5, -18],
      [-5, 3, -38],
      [-10, 1, -60],
      [2, -2, -80],
      [12, 2, -102],
      [6, 5, -124],
      [-7, 3, -146],
      [-9, 0, -168],
      [1, -1, -190],
      [5, 2, -212],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    false,
    "centripetal",
  );
}

/* ------------------------------ tern model ------------------------------ */

type WingFlex = {
  geometry: THREE.BufferGeometry;
  base: Float32Array;
  side: 1 | -1;
  reach: Float32Array;
  u: Float32Array;
  lag: Float32Array;
  tip: Float32Array;
};
type TernRig = {
  root: THREE.Group;
  model: THREE.Group;
  head: THREE.Group;
  tailPivot: THREE.Group;
  flex: WingFlex[];
  streamers: THREE.Object3D[];
  /** The eye that winks. Vertical scale closes it. */
  winkEye: THREE.Object3D;
  /** Dark lid that drops over the winking eye. */
  winkLid: THREE.Object3D;
  dispose: () => void;
};

const WING_SPAN = 1.85;

/** One wingbeat: a slightly longer, softer upstroke and a firmer downstroke, never a plain sine. */
const wingWave = (phase: number) => Math.sin(phase) + 0.22 * Math.sin(2 * phase + 0.8);

/**
 * Bends the wing in two joints. The inner arm leads, then the outer hand lags,
 * so the tip flexes like a living wing instead of one rigid plank.
 */
function flexWing(item: WingFlex, amplitude: number, phase: number, updateNormals: boolean) {
  const position = item.geometry.getAttribute("position") as THREE.BufferAttribute;
  const base = item.base;
  for (let i = 0; i < position.count; i += 1) {
    const by = base[i * 3 + 1]!;
    const bz = base[i * 3 + 2]!;
    const reach = item.reach[i]!;
    const uu = item.u[i]!;
    const hand = THREE.MathUtils.clamp((uu - 0.42) / 0.58, 0, 1);
    const angle = THREE.MathUtils.clamp(
      amplitude * item.lag[i]! * wingWave(phase - 1.25 * uu - 0.28 * hand),
      -1.05,
      1.05,
    );
    const twist = item.tip[i]! * Math.sin(phase - 0.6 - 0.7 * hand);
    position.setXYZ(i, item.side * reach * Math.cos(angle), by + reach * Math.sin(angle), bz + twist);
  }
  position.needsUpdate = true;
  if (updateNormals) item.geometry.computeVertexNormals();
}

function wingFlexFrom(geometry: THREE.BufferGeometry, side: 1 | -1): WingFlex {
  const base = Float32Array.from((geometry.getAttribute("position") as THREE.BufferAttribute).array);
  const count = base.length / 3;
  const reach = new Float32Array(count);
  const u = new Float32Array(count);
  const lag = new Float32Array(count);
  const tip = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const r = Math.abs(base[i * 3]!);
    const uu = r / WING_SPAN;
    reach[i] = r;
    u[i] = uu;
    lag[i] = 0.22 + 0.78 * Math.pow(uu, 1.15);
    tip[i] = uu * uu * 0.05;
  }
  return { geometry, base, side, reach, u, lag, tip };
}

const follow = (current: number, goal: number, rate: number, dt: number) => current + (goal - current) * (1 - Math.exp(-rate * dt));

/** Half-thickness of a smooth section: round at the front, sharp at the back. */
function foil(t: number) {
  const x = THREE.MathUtils.clamp(t, 0, 1);
  return 0.5 * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x * x * x - 0.1036 * x * x * x * x);
}

/**
 * If the highest point faces down, the winding is inside out. Flip it so the light catches the upper surface.
 */
function faceNormalsUp(geometry: THREE.BufferGeometry) {
  geometry.computeVertexNormals();
  const pos = geometry.getAttribute("position");
  const nor = geometry.getAttribute("normal");
  let best = 0;
  let bestY = -Infinity;
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    if (y > bestY) {
      bestY = y;
      best = i;
    }
  }
  if ((nor.getY(best) ?? 0) >= 0) return;
  const index = geometry.getIndex();
  if (!index) return;
  for (let i = 0; i < index.count; i += 3) {
    const swap = index.getX(i + 1);
    index.setX(i + 1, index.getX(i + 2));
    index.setX(i + 2, swap);
  }
  geometry.computeVertexNormals();
}

/** A long tern wing with camber, secondary scallops, and notched outer primaries. Root to tip along x. */
function wingGeometry(side: 1 | -1, nu = 36, half = 10): THREE.BufferGeometry {
  const NU = nu;
  const HALF = half;
  const AROUND = HALF * 2;
  const span = WING_SPAN;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let iu = 0; iu <= NU; iu += 1) {
    const u = iu / NU;
    const tip = THREE.MathUtils.smoothstep(u, 0.7, 0.98);
    const fingers = tip * (0.5 + 0.5 * Math.sin(((u - 0.7) / 0.3) * Math.PI * 4));
    const secondaries = u > 0.16 && u < 0.66 ? 0.5 + 0.5 * Math.sin(u * Math.PI * 12) : 0;
    const chord = THREE.MathUtils.lerp(0.76, 0.05, Math.pow(u, 0.8)) * (1 - fingers * 0.38) * (1 - secondaries * 0.035);
    // Gull arch: the arm rises, the hand eases, the tip feathers thin out.
    const lift = 0.1 * u + 0.21 * Math.sin(u * Math.PI * 0.78) - 0.055 * Math.pow(u, 2.2);
    const le = -0.2 - 0.25 * Math.pow(u, 1.15);
    const bulk = THREE.MathUtils.lerp(1.08, 0.07, Math.pow(u, 0.8)) * (1 - fingers * 0.16);
    for (let ia = 0; ia < AROUND; ia += 1) {
      const upper = ia <= HALF;
      const chordT = upper ? ia / HALF : (AROUND - ia) / HALF;
      const sign = upper ? 1 : -1;
      const camber = foil(chordT) * bulk;
      positions.push(side * u * span, lift + sign * camber, le + chordT * chord);
      uvs.push(u, upper ? chordT * 0.5 : 0.5 + chordT * 0.5);
    }
  }
  for (let iu = 0; iu < NU; iu += 1) {
    for (let ia = 0; ia < AROUND; ia += 1) {
      const a = iu * AROUND + ia;
      const b = iu * AROUND + ((ia + 1) % AROUND);
      const c = a + AROUND;
      const d = (iu + 1) * AROUND + ((ia + 1) % AROUND);
      if (side === 1) indices.push(a, c, b, b, c, d);
      else indices.push(a, b, c, b, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  faceNormalsUp(geometry);
  return geometry;
}

/** One half of the forked tail: a long tapering streamer with thickness and feather UVs. */
function streamerGeometry(): THREE.BufferGeometry {
  const rings = 18;
  const segs = 12;
  const length = 0.66;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= rings; i += 1) {
    const t = i / rings;
    const tip = THREE.MathUtils.smoothstep(t, 0.78, 1);
    const rx = (0.058 * Math.pow(1 - t, 0.78) + 0.007) * (1 - tip * 0.78);
    const ry = rx * 0.38;
    for (let s = 0; s < segs; s += 1) {
      const angle = (s / segs) * Math.PI * 2;
      positions.push(Math.cos(angle) * rx, Math.sin(angle) * ry, t * length);
      uvs.push(s / segs, t);
    }
  }
  for (let i = 0; i < rings; i += 1) {
    for (let s = 0; s < segs; s += 1) {
      const a = i * segs + s;
      const b = i * segs + ((s + 1) % segs);
      const c = a + segs;
      const d = b + segs;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function paintBeak(geometry: THREE.BufferGeometry, length: number) {
  const pos = geometry.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i += 1) {
    const t = THREE.MathUtils.clamp(pos.getY(i) / length, 0, 1);
    tmp.copy(CORAL).lerp(SANDY, 0.18 * (1 - t));
    tmp.lerp(BEAK_TIP, THREE.MathUtils.smoothstep(t, 0.78, 1));
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
}

function curveMandible(geometry: THREE.BufferGeometry, length: number, droop: number) {
  const pos = geometry.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const t = THREE.MathUtils.clamp(pos.getY(i) / length, 0, 1);
    pos.setZ(i, pos.getZ(i) - droop * t * t);
  }
  pos.needsUpdate = true;
  geometry.computeVertexNormals();
}

function featherMaterial(maps: FeatherMaps, extra: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({
    map: maps.albedo,
    normalMap: maps.normal,
    roughnessMap: maps.roughness,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.42,
    normalScale: new THREE.Vector2(1.35, 1.35),
    ...extra,
  });
}

/** A sculpted Arctic tern: pearl belly, silver mantle, black cap, feathered wings, forked tail. Forward is -z. */
function buildTern(quality: SceneQuality, anisotropy: number): TernRig {
  const root = new THREE.Group();
  const model = new THREE.Group();
  root.add(model);
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const bodyMaps = bakeBodyFeathers(quality.featherBake, anisotropy);
  const wingMaps = bakeWingFeathers(quality.wingBakeW, quality.wingBakeH, anisotropy);
  const tailMaps = bakeTailFeathers(quality.tailBake, anisotropy);
  track({ dispose: () => disposeMaps(bodyMaps) });
  track({ dispose: () => disposeMaps(wingMaps) });
  track({ dispose: () => disposeMaps(tailMaps) });

  const feather = track(featherMaterial(bodyMaps));
  const wingMaterial = track(featherMaterial(wingMaps, { side: THREE.DoubleSide, envMapIntensity: 0.38, normalScale: new THREE.Vector2(1.7, 1.7) }));
  wingMaterial.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `float rim = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 3.2);
       outgoingLight += vec3(1.0, 0.86, 0.68) * rim * 0.11;
       #include <opaque_fragment>`,
    );
  };
  const tailMaterial = track(featherMaterial(tailMaps));
  const beakMat = track(new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.02,
    envMapIntensity: 0.35,
  }));
  const eyeMat = track(new THREE.MeshPhysicalMaterial({
    color: "#07080c",
    roughness: 0.05,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.35,
  }));
  const glintMat = track(new THREE.MeshBasicMaterial({ color: "#fffaf6" }));
  const lidMat = track(new THREE.MeshStandardMaterial({ color: CROWN, roughness: 0.86, metalness: 0, side: THREE.DoubleSide }));
  const socketMat = track(new THREE.MeshStandardMaterial({ color: "#1b1e24", roughness: 0.9, metalness: 0 }));
  const ringMat = track(new THREE.MeshStandardMaterial({ color: PEARL, roughness: 0.72, metalness: 0 }));

  // Sleek fuselage: pointed tail, full breast, pinched neck, rounded crown. Laid along -z.
  const profile = [
    [0.004, 0],
    [0.018, 0.08],
    [0.038, 0.22],
    [0.058, 0.38],
    [0.08, 0.54],
    [0.096, 0.7],
    [0.11, 0.86],
    [0.114, 1.02],
    [0.1, 1.16],
    [0.072, 1.28],
    [0.046, 1.38],
    [0.044, 1.46],
    [0.064, 1.56],
    [0.08, 1.64],
    [0.072, 1.72],
    [0.046, 1.8],
    [0.02, 1.85],
    [0.006, 1.88],
  ].map(([r, y]) => new THREE.Vector2(r!, y!));
  const bodyGeometry = track(new THREE.LatheGeometry(profile, quality.latheSegs));
  const body = new THREE.Mesh(bodyGeometry, feather);
  body.rotation.x = -Math.PI / 2;
  body.position.z = 0.96;
  model.add(body);

  // Beak and eyes share this pivot so a wink can tilt the head without leaving the skull.
  const head = new THREE.Group();
  head.position.set(0, 0, -0.58);
  model.add(head);

  const mandible = (length: number, thick: number, droop: number) => {
    const pts = [
      [thick, 0],
      [thick * 0.94, length * 0.1],
      [thick * 0.7, length * 0.32],
      [thick * 0.42, length * 0.58],
      [thick * 0.16, length * 0.82],
      [0.001, length],
    ].map(([r, y]) => new THREE.Vector2(r!, y!));
    const geometry = track(new THREE.LatheGeometry(pts, quality.beakSegs));
    paintBeak(geometry, length);
    curveMandible(geometry, length, droop);
    const mesh = new THREE.Mesh(geometry, beakMat);
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
  };
  const upper = mandible(0.31, 0.021, 0.028);
  // Beak stays on the skull. The head pivot only carries the eyes, so a wink cannot pull the beak off.
  upper.position.set(0, 0.012, -0.8);
  const lower = mandible(0.23, 0.012, 0.01);
  lower.position.set(0, -0.01, -0.79);
  model.add(upper, lower);

  // Eyes sit inside the head, on the cheek just under the black cap. Only the dome shows.
  const eyeGeo = track(new THREE.SphereGeometry(0.024, 24, 18));
  const socketGeo = track(new THREE.SphereGeometry(0.027, 16, 12));
  const ringGeo = track(new THREE.SphereGeometry(0.031, 14, 10));
  const glintGeo = track(new THREE.SphereGeometry(0.0065, 10, 8));
  const lidGeo = track(new THREE.SphereGeometry(0.025, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.46));
  let winkEye: THREE.Object3D | null = null;
  let winkLid: THREE.Object3D | null = null;
  for (const side of [1, -1] as const) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.058, 0.004, -0.036);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.scale.set(1, 1, 0.32);
    const socket = new THREE.Mesh(socketGeo, socketMat);
    socket.scale.set(1, 0.92, 0.7);
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    const glint = new THREE.Mesh(glintGeo, glintMat);
    glint.position.set(side * -0.004, 0.006, -0.016);
    eye.add(glint);
    pivot.add(ring, socket, eye);
    head.add(pivot);
    if (side === -1) {
      const lid = new THREE.Mesh(lidGeo, lidMat);
      lid.rotation.x = -0.25;
      pivot.add(lid);
      winkEye = eye;
      winkLid = lid;
    }
  }

  const scapularGeo = track(new THREE.SphereGeometry(1, 16, 12));
  for (const side of [1, -1] as const) {
    const scapular = new THREE.Mesh(scapularGeo, feather);
    scapular.position.set(side * 0.078, 0.038, -0.16);
    scapular.scale.set(0.11, 0.046, 0.18);
    scapular.rotation.z = side * -0.18;
    model.add(scapular);
  }

  const flex: WingFlex[] = [];
  for (const side of [1, -1] as const) {
    const geometry = track(wingGeometry(side, quality.wingU, quality.wingHalf));
    flex.push(wingFlexFrom(geometry, side));
    const wing = new THREE.Mesh(geometry, wingMaterial);
    wing.position.set(0, 0.048, -0.18);
    model.add(wing);
  }

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.018, 0.7);
  const streamers: THREE.Object3D[] = [];
  for (const side of [1, -1] as const) {
    const streamer = new THREE.Mesh(track(streamerGeometry()), tailMaterial);
    streamer.position.set(side * 0.028, 0, 0);
    streamer.rotation.y = side * 0.34;
    streamer.rotation.x = 0.1;
    tailPivot.add(streamer);
    streamers.push(streamer);
  }
  model.add(tailPivot);

  // A small warm light under the belly, still felt on the clouds below.
  const glowLight = new THREE.PointLight(PUMPKIN, 1.35, 7, 1.6);
  glowLight.position.set(0, -0.55, 0.1);
  model.add(glowLight);

  model.scale.setScalar(1.12);
  return {
    root,
    model,
    head,
    tailPivot,
    flex,
    streamers,
    winkEye: winkEye ?? head,
    winkLid: winkLid ?? head,
    dispose: () => disposables.forEach((item) => item.dispose()),
  };
}

/** Once-baked sky probe so the tern picks up the same morning light as the clouds. */
function bakeSkyEnvironment(renderer: THREE.WebGLRenderer, size: number) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const geometry = new THREE.SphereGeometry(8, 24, 12);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: SKY[0]!.zenith.clone() },
      uMid: { value: SKY[0]!.mid.clone() },
      uHorizon: { value: SKY[0]!.horizon.clone() },
      uSunDir: { value: new THREE.Vector3(0.42, 0.62, 0.38).normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      void main() {
        vec3 d = normalize(vDir);
        float up = d.y * 0.5 + 0.5;
        vec3 c = mix(uHorizon, uMid, smoothstep(0.28, 0.55, up));
        c = mix(c, uZenith, smoothstep(0.52, 0.92, up));
        float sun = pow(max(dot(d, normalize(uSunDir)), 0.0), 42.0);
        c += vec3(1.0, 0.93, 0.8) * sun * 1.6;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  envScene.add(new THREE.Mesh(geometry, material));
  const target = pmrem.fromScene(envScene, 0.04, 0.1, 20, { size });
  geometry.dispose();
  material.dispose();
  pmrem.dispose();
  return {
    texture: target.texture,
    dispose: () => target.dispose(),
  };
}

/* ------------------------------ clouds ------------------------------ */

/**
 * Soft cloud cards around the flight path. Each card is a camera-facing billboard
 * shaded with noise, so the sky reads as mist instead of a pile of balls.
 */
function buildClouds(
  path: THREE.CatmullRomCurve3,
  atlas: THREE.CanvasTexture,
  count = 36,
  fullLayers = true,
): { mesh: THREE.InstancedMesh; material: THREE.ShaderMaterial; dispose: () => void } {
  const rand = rng(11);
  const cards: Array<{ position: THREE.Vector3; size: number; seed: number; soft: number }> = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < count; i += 1) {
    const u = 0.12 + (i / count) * 0.84;
    const point = path.getPointAt(u);
    const tangent = path.getTangentAt(u);
    const side = new THREE.Vector3().crossVectors(tangent, up).normalize();
    const bank = rand();
    const size = bank > 0.72 ? 9 + rand() * 8 : 4.2 + rand() * 5.5;
    const angle = rand() * Math.PI * 2;
    const distance = 11 + rand() * 16;
    const lift = (bank > 0.72 ? 6 + rand() * 8 : (rand() - 0.35) * 7);
    const centre = point.clone().addScaledVector(side, Math.cos(angle) * distance).addScaledVector(up, lift);
    const layers = fullLayers ? (bank > 0.72 ? 4 : 6) : bank > 0.72 ? 3 : 4;
    for (let k = 0; k < layers; k += 1) {
      const spread = size * 0.55;
      const offset = new THREE.Vector3((rand() - 0.5) * spread, (rand() - 0.45) * spread * 0.45, (rand() - 0.5) * spread);
      cards.push({
        position: centre.clone().add(offset),
        size: size * (k === 0 ? 1 : 0.55 + rand() * 0.4),
        seed: rand() * 20,
        soft: (bank > 0.72 ? 0.28 : 0.42) + rand() * 0.22,
      });
    }
  }
  const geometry = new THREE.PlaneGeometry(1, 1);
  const seeds = new Float32Array(cards.map((card) => card.seed));
  const softs = new Float32Array(cards.map((card) => card.soft));
  geometry.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 1));
  geometry.setAttribute("aSoft", new THREE.InstancedBufferAttribute(softs, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: true,
    uniforms: {
      uLit: { value: LINEN.clone() },
      uShade: { value: MARIAN.clone() },
      uWarm: { value: SANDY.clone() },
      uSun: { value: 0.15 },
      uAtlas: { value: atlas },
      uCols: { value: CLOUD_ATLAS_COLS },
      uRows: { value: CLOUD_ATLAS_ROWS },
    },
    vertexShader: `
      attribute float aSeed;
      attribute float aSoft;
      varying vec2 vUv;
      varying float vSeed;
      varying float vSoft;
      varying float vDist;
      void main() {
        vUv = uv;
        vSeed = aSeed;
        vSoft = aSoft;
        vec3 center = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float size = length(instanceMatrix[0].xyz);
        vec3 right = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]));
        vec3 up = normalize(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]));
        vec3 world = center + right * position.x * size + up * position.y * size * 0.72;
        vec4 mv = viewMatrix * vec4(world, 1.0);
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec2 vUv;
      varying float vSeed;
      varying float vSoft;
      varying float vDist;
      uniform vec3 uLit;
      uniform vec3 uShade;
      uniform vec3 uWarm;
      uniform float uSun;
      uniform sampler2D uAtlas;
      uniform float uCols;
      uniform float uRows;
      void main() {
        float cell = mod(floor(vSeed), uCols * uRows);
        vec2 origin = vec2(mod(cell, uCols), floor(cell / uCols));
        vec2 atlasUv = (origin + vUv) / vec2(uCols, uRows);
        vec4 baked = texture2D(uAtlas, atlasUv);
        float alpha = baked.a * vSoft * smoothstep(1.4, 7.0, vDist);
        if (alpha < 0.015) discard;
        vec3 col = mix(uShade, uLit, baked.r);
        col = mix(col, uWarm, baked.g * (0.25 + uSun * 0.75));
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, cards.length);
  const matrix = new THREE.Matrix4();
  cards.forEach((card, index) => {
    matrix.compose(card.position, new THREE.Quaternion(), new THREE.Vector3(card.size, card.size, card.size));
    mesh.setMatrixAt(index, matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return {
    mesh,
    material,
    dispose: () => {
      geometry.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
}

/* ------------------------------ contrail ------------------------------ */

const RIBBON_SAMPLES = 72;

/** A flat luminous ribbon that follows the spline behind the tern: Linen near it, Sandy Brown further back, then gone. */
function buildRibbon() {
  const positions = new Float32Array(RIBBON_SAMPLES * 2 * 3);
  const along = new Float32Array(RIBBON_SAMPLES * 2);
  const indices: number[] = [];
  for (let i = 0; i < RIBBON_SAMPLES; i += 1) {
    along[i * 2] = i / (RIBBON_SAMPLES - 1);
    along[i * 2 + 1] = i / (RIBBON_SAMPLES - 1);
    if (i < RIBBON_SAMPLES - 1) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("along", new THREE.BufferAttribute(along, 1));
  geometry.setIndex(indices);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uNear: { value: LINEN.clone() }, uFar: { value: SANDY.clone() }, uAlpha: { value: 1 } },
    vertexShader: `
      attribute float along;
      varying float vAlong;
      void main() {
        vAlong = along;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying float vAlong;
      uniform vec3 uNear;
      uniform vec3 uFar;
      uniform float uAlpha;
      void main() {
        vec3 colour = mix(uNear, uFar, smoothstep(0.0, 0.9, vAlong));
        float alpha = pow(1.0 - vAlong, 1.45) * 0.42 * uAlpha;
        gl_FragColor = vec4(colour, alpha);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return { mesh, positions, geometry, material };
}

/* ------------------------------ sky ------------------------------ */

function buildSky(noise: THREE.DataTexture) {
  const geometry = new THREE.SphereGeometry(140, 24, 12);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color() },
      uMid: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0.1, 0.16, -1).normalize() },
      uSun: { value: 0 },
      uTime: { value: 0 },
      uNoise: { value: noise },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform float uSun;
      uniform float uTime;
      uniform sampler2D uNoise;
      float sampleNoise(vec2 p, float channel) {
        vec2 uv = clamp(p / 12.0 + 0.5, 0.001, 0.999);
        vec4 n = texture2D(uNoise, uv);
        return channel < 0.5 ? n.r : n.g;
      }
      void main() {
        vec3 d = normalize(vDir);
        float up = max(d.y, 0.0);
        vec3 c = mix(uHorizon, uMid, smoothstep(0.0, 0.22, up));
        c = mix(c, uZenith, smoothstep(0.1, 0.62, up));
        float glow = pow(max(dot(d, normalize(uSunDir)), 0.0), 5.0);
        c = mix(c, vec3(1.0, 0.62, 0.3), glow * uSun * 0.5);
        // Wispy high altitude haze: stretched baked fbm streaks, lit by the horizon colour.
        vec2 q = d.xz / (d.y + 0.42);
        float wisp = sampleNoise(vec2(q.x + uTime / 0.9, q.y - uTime * 0.4 / 2.6), 0.0);
        float streak = smoothstep(0.46, 0.86, wisp) * smoothstep(0.04, 0.4, d.y) * (1.0 - smoothstep(0.75, 1.0, d.y));
        c = mix(c, mix(uHorizon, vec3(1.0, 0.93, 0.88), 0.5), streak * 0.3);
        // Soft tonal mottling so no part of the sky is a flat gradient.
        c *= 0.94 + 0.12 * sampleNoise(q, 1.0);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return { mesh, geometry, material };
}

/**
 * A third person chase flight: the camera sits behind and above the tern while it flies a winding spline into depth,
 * between and past volumetric style clouds. Scroll progress (0..1) moves the tern along the spline.
 * The renderer pauses when the scene is off screen or the tab is hidden, and pixel ratio is capped for modest GPUs.
 */
export default function TernScene3D({ progress, onFail, onReady, ariaLabel }: { progress: MotionValue<number>; onFail: () => void; onReady?: () => void; ariaLabel: string }) {
  const host = useRef<HTMLDivElement>(null);
  const failRef = useRef(onFail);
  failRef.current = onFail;
  const readyRef = useRef(onReady);
  readyRef.current = onReady;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let cancelled = false;
    let teardown: (() => void) | undefined;
    let idleId = 0;
    let rafWait = 0;
    const quality = detectSceneQuality();

    const start = () => {
      if (cancelled || !host.current) return;
      teardown = mountScene(host.current);
      if (cancelled) {
        teardown();
        teardown = undefined;
      }
    };

    const afterPaint = () => {
      rafWait = requestAnimationFrame(() => {
        const idle = window.requestIdleCallback;
        if (idle) idleId = idle(() => start(), { timeout: 280 });
        else idleId = window.setTimeout(start, 24);
      });
    };
    rafWait = requestAnimationFrame(afterPaint);

    function mountScene(root: HTMLDivElement) {
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        stencil: false,
        depth: true,
        powerPreference: "default",
      });
    } catch {
      failRef.current();
      return () => undefined;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;
    renderer.shadowMap.enabled = false;
    let dprCap = quality.dprCap;
    const pixelRatio = () => Math.min(window.devicePixelRatio || 1, dprCap);
    renderer.setPixelRatio(pixelRatio());
    renderer.domElement.style.cssText = "display:block;width:100%;height:100%";
    root.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(MARIAN.clone(), 0.012);
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 320);
    const path = buildPath();
    const pathLength = path.getLength();

    let cloudAtlas: THREE.CanvasTexture;
    let skyNoise: THREE.DataTexture;
    try {
      cloudAtlas = bakeCloudAtlas(quality.bakeSize);
      skyNoise = bakeSkyNoise(quality.skyBake);
    } catch {
      renderer.dispose();
      renderer.domElement.remove();
      failRef.current();
      return () => undefined;
    }
    const sky = buildSky(skyNoise);
    scene.add(sky.mesh);

    let skyEnv: { texture: THREE.Texture; dispose: () => void };
    try {
      skyEnv = bakeSkyEnvironment(renderer, quality.envSize);
    } catch {
      sky.geometry.dispose();
      sky.material.dispose();
      cloudAtlas.dispose();
      skyNoise.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      failRef.current();
      return () => undefined;
    }
    scene.environment = skyEnv.texture;

    const hemi = new THREE.HemisphereLight(0xd7e4f2, MARIAN, 0.78);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff1de, 1.62);
    key.position.set(3.4, 5.8, 2.2);
    scene.add(key);
    const fill = new THREE.DirectionalLight(MARIAN, 0.34);
    fill.position.set(-5, 1.2, -4);
    scene.add(fill);
    const viewFill = new THREE.DirectionalLight(LINEN, 0.88);
    viewFill.position.set(-1.6, 2.2, 8);
    scene.add(viewFill);
    const edge = new THREE.DirectionalLight(SANDY, 0.5);
    edge.position.set(6, 1.4, -2);
    scene.add(edge);
    const rim = new THREE.DirectionalLight(0xffe2c4, 0.62);
    rim.position.set(-1.8, 2.4, -6.8);
    scene.add(rim);

    let tern: TernRig;
    try {
      tern = buildTern(quality, Math.min(4, renderer.capabilities.getMaxAnisotropy()));
    } catch {
      skyEnv.dispose();
      sky.geometry.dispose();
      sky.material.dispose();
      cloudAtlas.dispose();
      skyNoise.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      failRef.current();
      return () => undefined;
    }
    scene.add(tern.root);
    const bank = new THREE.Group();
    tern.root.remove(tern.model);
    bank.add(tern.model);
    tern.root.add(bank);
    // Model forward is -z and lookAt aims +z, so yaw PI flies away from the camera.
    // Scroll 0 starts near yaw 0 instead: the face points back at the visitor.

    const clouds = buildClouds(path, cloudAtlas, quality.cloudCount, quality.fullLayers);
    scene.add(clouds.mesh);
    const ribbon = buildRibbon();
    scene.add(ribbon.mesh);

    let width = 1;
    let height = 1;
    // Chase camera framing: portrait screens get a wider lens, a longer pull back and a lower tern.
    const rig = { back: 8.6, up: 2.4, drop: 1.5, portrait: false };
    const resize = () => {
      width = Math.max(1, root.clientWidth);
      height = Math.max(1, root.clientHeight);
      renderer.setPixelRatio(pixelRatio());
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      const portrait = width < height;
      camera.fov = portrait ? 62 : 48;
      rig.portrait = portrait;
      rig.back = portrait ? 11 : 8.6;
      rig.up = portrait ? 2.5 : 2.05;
      rig.drop = portrait ? 1.35 : 0.85;
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(root);

    let visible = true;
    let tabVisible = document.visibilityState !== "hidden";
    let raf = 0;
    let last = performance.now();
    let frame: (now: number) => void = () => undefined;
    const kick = () => {
      if (!raf && visible && tabVisible && !cancelled) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    const io = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
      if (visible && tabVisible) kick();
      else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    });
    const onVisibility = () => {
      tabVisible = document.visibilityState !== "hidden";
      if (visible && tabVisible) kick();
      else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    // Subtle mouse parallax. Mouse only, never touch.
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    const onPointer = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      mouse.tx = (event.clientX / window.innerWidth - 0.5) * 2;
      mouse.ty = (event.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener("pointermove", onPointer, { passive: true });
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const colours = { zenith: new THREE.Color(), mid: new THREE.Color(), horizon: new THREE.Color(), sun: 0 };
    const up = new THREE.Vector3(0, 1, 0);
    const tangent = new THREE.Vector3();
    const tangentNext = new THREE.Vector3();
    const ternPosition = new THREE.Vector3();
    const camTarget = new THREE.Vector3();
    const look = new THREE.Vector3();
    const lookGoal = new THREE.Vector3();
    const side = new THREE.Vector3();
    const cross = new THREE.Vector3();
    const sample = new THREE.Vector3();
    const ahead = new THREE.Vector3();

    const u0 = 0.045;
    const u1 = 0.975;
    let smooth = progress.get();
    let smoothVelocity = 0;
    let bankAngle = 0;
    let bankVelocity = 0;
    let pitchAngle = 0;
    let headYaw = 0;
    let headPitch = 0;
    let tailYaw = 0;
    let tailPitch = 0;
    let flapEnergy = 0.12;
    let wingPhase = 0;
    let camBlend = 0;
    let modelYaw = 0;
    const heading = new THREE.Vector3();
    let initialised = false;
    let framesDrawn = 0;
    let show = 0;
    let winkFrom = -1;
    let nextWink = 1.2;
    let lastDraw = 0;
    let slowFrames = 0;
    let wingTick = 0;
    const minFrame = 1000 / quality.fps - 0.5;
    const coverEl = document.querySelector(".intro-cover");
    const cover = () => Boolean(coverEl?.isConnected && coverEl.getAttribute("data-phase") === "on");

    /** Scroll span of the opening hover, the half-turn, and the pull back into the chase. */
    const OPENING_END = 0.28;
    /** 0 while the tern hovers facing the visitor, 1 once the half-turn into the clouds is done. */
    const turnOf = (progressValue: number) => THREE.MathUtils.smootherstep(progressValue, 0, OPENING_END);
    /** One wink: a smooth close, a clear hold, a smooth open. Returns 0..1 shut. */
    const winkShut = (started: number, nowT: number) => {
      const t = nowT - started;
      if (t < 0 || t > 0.55) return 0;
      if (t < 0.14) return THREE.MathUtils.smoothstep(t, 0, 0.14);
      if (t < 0.36) return 1;
      return 1 - THREE.MathUtils.smoothstep(t, 0.36, 0.55);
    };

    const arcPoint = (arc: number, out: THREE.Vector3) => {
      // Arc length parameter; before the start of the spline the flight line is extended straight back.
      if (arc >= 0) return path.getPointAt(Math.min(1, arc), out);
      path.getPointAt(0, out);
      path.getTangentAt(0, tangent);
      return out.addScaledVector(tangent, arc * pathLength);
    };

    frame = (now: number) => {
      raf = 0;
      if (!visible || !tabVisible || cancelled) return;
      raf = requestAnimationFrame(frame);
      if (now - lastDraw < minFrame) return;
      const frameMs = now - last;
      const dt = Math.min(0.05, frameMs / 1000);
      last = now;
      lastDraw = now;
      if (frameMs > Math.max(28, minFrame + 10)) {
        slowFrames += 1;
        if (slowFrames > 48 && dprCap > 1) {
          dprCap = Math.max(1, dprCap - 0.25);
          slowFrames = 0;
          renderer.setPixelRatio(pixelRatio());
          renderer.setSize(width, height, false);
        }
      } else if (slowFrames > 0) slowFrames -= 1;
      if (!cover()) show += dt;
      const time = show;
      const damp = 1 - Math.exp(-dt * 5);

      // Critically damped follow of the scroll position: no overshoot, no stepping on wheel ticks.
      const target = THREE.MathUtils.clamp(progress.get(), 0, 1);
      {
        const omega = 2 / 0.38;
        const x = omega * dt;
        const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
        const change = smooth - target;
        const temp = (smoothVelocity + omega * change) * dt;
        smoothVelocity = (smoothVelocity - omega * temp) * decay;
        smooth = target + (change + temp) * decay;
      }
      mouse.x += (mouse.tx - mouse.x) * damp;
      mouse.y += (mouse.ty - mouse.y) * damp;

      const u = THREE.MathUtils.lerp(u0, u1, smooth);
      path.getPointAt(u, ternPosition);
      path.getTangentAt(u, tangent);
      path.getTangentAt(Math.min(1, u + 0.012), tangentNext);
      // The heading eases toward the spline tangent, so the nose never snaps at a control point.
      if (!initialised) heading.copy(tangent);
      else heading.lerp(tangent, 1 - Math.exp(-dt * 7)).normalize();

      // 0 at the opening hover, 1 after the banked half-turn into the flight line.
      const turn = turnOf(smooth);
      const facing = 1 - THREE.MathUtils.smoothstep(smooth, 0.012, 0.07);

      // Arrival is a short glide with two wingbeats. After that the hover just breathes.
      const arrive = reduceMotion ? 1 : THREE.MathUtils.smoothstep(show, 0.02, 0.9);
      const rhythm = Math.sin(time * 0.37) + 0.35 * Math.sin(time * 0.93 + 1.3);
      const cruise = THREE.MathUtils.smoothstep(turn, 0.18, 0.72);
      const energyGoal = reduceMotion
        ? 0
        : Math.max(THREE.MathUtils.smoothstep(rhythm, -0.5, 0.75) * THREE.MathUtils.lerp(0.16, 1, cruise), Math.min(1, Math.abs(smoothVelocity) * 38), (1 - arrive) * 0.85);
      flapEnergy = follow(flapEnergy, energyGoal, 1.8, dt);
      const sweep = reduceMotion ? 0 : Math.sin(turn * Math.PI);
      wingPhase += dt * (reduceMotion ? 0 : THREE.MathUtils.lerp(11, 1.6, arrive) + sweep * 5);
      const amplitude = (reduceMotion ? 0.03 : THREE.MathUtils.lerp(0.055, 0.34, flapEnergy)) + (1 - arrive) * 0.28 + sweep * 0.46;
      wingTick += 1;
      const updateNormals = wingTick % quality.normalEvery === 0;
      for (const item of tern.flex) flexWing(item, amplitude, wingPhase, updateNormals);

      const lift = reduceMotion ? 0 : -wingWave(wingPhase - 0.45) * 0.045 * flapEnergy;
      const floatY = (reduceMotion ? 0 : Math.sin(time * 1.05) * 0.05 * (1 - 0.4 * flapEnergy)) + lift;
      tern.root.position.set(ternPosition.x, ternPosition.y + floatY, ternPosition.z);
      const glide = (1 - arrive) * (1 - turn);
      side.crossVectors(heading, up).normalize();
      tern.root.position.addScaledVector(side, glide * 1.25);
      tern.root.position.y -= glide * 0.55;
      ahead.copy(tern.root.position).add(heading);
      tern.root.lookAt(ahead);
      const faceYaw = THREE.MathUtils.lerp(0.85, 0.28, arrive);
      const yawGoal = THREE.MathUtils.lerp(faceYaw, Math.PI, turn);
      // Ease yaw in time as well as scroll, so the half-turn stays continuous through a fast wheel tick.
      modelYaw = initialised ? follow(modelYaw, yawGoal, 7.5, dt) : yawGoal;
      tern.model.rotation.y = modelYaw;

      // Bank into each turn with a soft spring, and pitch with the climb.
      // The opening half-turn adds its own roll and a small nose-up, then hands back to the path.
      cross.crossVectors(tangent, tangentNext);
      const bankGoal = THREE.MathUtils.clamp(-cross.y * 70, -0.65, 0.65) + (reduceMotion ? 0 : Math.sin(time * 0.8) * 0.03 * cruise);
      bankVelocity += (18 * (bankGoal - bankAngle) - 12 * bankVelocity) * dt;
      bankAngle = THREE.MathUtils.clamp(bankAngle + bankVelocity * dt, -0.55, 0.55);
      const turnBank = reduceMotion ? 0 : Math.sin(turn * Math.PI) * 1.05;
      const hoverCalm = THREE.MathUtils.smoothstep(smooth, 0.01, OPENING_END);
      bank.rotation.z = (reduceMotion ? 0 : bankAngle * hoverCalm) + turnBank;
      const pitchGoal = THREE.MathUtils.clamp(-heading.y * 0.9, -0.4, 0.4) + (reduceMotion ? 0 : Math.cos(wingPhase - 0.45) * 0.03 * flapEnergy);
      pitchAngle = follow(pitchAngle, pitchGoal, 4.5, dt);
      const turnPitch = reduceMotion ? 0 : Math.sin(turn * Math.PI) * 0.28;
      bank.rotation.x = pitchAngle * THREE.MathUtils.lerp(reduceMotion ? 0 : 0.1, 1, turn) + turnPitch;

      if (!reduceMotion && facing > 0.92 && arrive > 0.96 && show >= nextWink && show - winkFrom > 0.6) {
        winkFrom = show;
        nextWink = show + 4.5;
      }
      const shut = reduceMotion ? 0 : winkShut(winkFrom, show) * facing * arrive;
      tern.winkEye.scale.y = THREE.MathUtils.lerp(1, 0.08, shut);
      tern.winkLid.rotation.x = THREE.MathUtils.lerp(-0.25, -1.25, shut);

      // Follow-through: the head lags the body and keeps looking where it is going, the tail swings the other way.
      // A small tilt rides along with the wink, then settles.
      headYaw = follow(headYaw, -bankAngle * 0.45, 3.4, dt);
      headPitch = follow(headPitch, -pitchAngle * 0.7 + (reduceMotion ? 0 : Math.sin(wingPhase - 0.9) * 0.03 * flapEnergy), 3, dt);
      tern.head.rotation.y = reduceMotion ? 0 : headYaw + sweep * 0.18;
      tern.head.rotation.x = reduceMotion ? 0 : headPitch;
      tern.head.rotation.z = reduceMotion ? 0 : -shut * 0.08;
      tailYaw = follow(tailYaw, bankAngle * 0.5, 2.6, dt);
      tailPitch = follow(tailPitch, pitchAngle * 0.28 + (reduceMotion ? 0 : Math.sin(wingPhase - 1.6) * 0.04 * flapEnergy), 2.2, dt);
      tern.tailPivot.rotation.y = reduceMotion ? 0 : tailYaw;
      tern.tailPivot.rotation.x = reduceMotion ? 0 : tailPitch;
      const tailSpread = 0.28 + flapEnergy * 0.08 + Math.abs(bankAngle) * 0.07 + cruise * 0.04;
      tern.streamers[0]!.rotation.y = tailSpread;
      tern.streamers[1]!.rotation.y = -tailSpread;
      tern.streamers[0]!.rotation.x = 0.1;
      tern.streamers[1]!.rotation.x = 0.1;

      // Stage 1 keeps the tern in the open center. Stage 2 slides it into the gap beside the cards. Stage 3 lowers it under the hub type.
      const greet = 1 - THREE.MathUtils.smootherstep(smooth, 0, OPENING_END);
      const heroW = 1 - THREE.MathUtils.smoothstep(smooth, 0.16, 0.34);
      const casesW = THREE.MathUtils.smoothstep(smooth, 0.28, 0.42) * (1 - THREE.MathUtils.smoothstep(smooth, 0.56, 0.7));
      const hubW = THREE.MathUtils.smoothstep(smooth, 0.62, 0.78);
      const shift = casesW * (rig.portrait ? 0.45 : 2.3);
      const drop = heroW * (rig.portrait ? 0.35 : 0.55) + casesW * 0.45 + hubW * (rig.portrait ? 0.7 : 1.2);
      const backDist = THREE.MathUtils.lerp(rig.back, rig.portrait ? 6.2 : 5.6, greet);
      const upDist = THREE.MathUtils.lerp(rig.up, rig.portrait ? 0.45 : 0.38, greet);
      arcPoint(u - (backDist + casesW * 0.8) / pathLength, camTarget);
      camTarget.y += upDist;
      camTarget.addScaledVector(side, mouse.x * 0.45 + shift + greet * (rig.portrait ? 0.16 : 0.32));
      camTarget.y -= mouse.y * 0.25;
      lookGoal.copy(tern.root.position).addScaledVector(heading, THREE.MathUtils.lerp(2.2, 0.02, greet));
      lookGoal.y += THREE.MathUtils.lerp(rig.drop + drop, rig.portrait ? 1.15 : 1.35, greet);
      if (!initialised) {
        camera.position.copy(camTarget);
        look.copy(lookGoal);
        initialised = true;
      } else {
        // The tern already rides the critically damped scroll. Camera and look stay on that same
        // progress, so chase distance and framing cannot drift apart on a fast flick either way.
        camera.position.copy(camTarget);
        look.copy(lookGoal);
      }
      camBlend = follow(camBlend, bankAngle * 0.03, 3, dt);
      camera.up.set(Math.sin(camBlend), Math.cos(camBlend), 0);
      camera.lookAt(look);

      // Sky, fog and light follow the scroll from morning blue to golden hour.
      skyAt(smooth, colours);
      const skyUniforms = sky.material.uniforms;
      (skyUniforms.uZenith!.value as THREE.Color).copy(colours.zenith);
      (skyUniforms.uMid!.value as THREE.Color).copy(colours.mid);
      (skyUniforms.uHorizon!.value as THREE.Color).copy(colours.horizon);
      skyUniforms.uSun!.value = colours.sun;
      skyUniforms.uTime!.value = time * 0.012;
      sky.mesh.position.copy(camera.position);
      (scene.fog as THREE.FogExp2).color.copy(colours.horizon).lerp(colours.mid, 0.5);
      hemi.color.copy(colours.mid).lerp(LINEN, 0.42);
      hemi.groundColor.copy(colours.horizon).lerp(LINEN, 0.5);
      key.color.set(0xfff1de).lerp(SANDY, smooth * 0.7);
      key.intensity = 1.62 - smooth * 0.18;
      viewFill.intensity = THREE.MathUtils.lerp(1.08, 0.58, turn);
      rim.color.copy(SANDY).lerp(LINEN, 0.35 - smooth * 0.12);
      rim.intensity = 0.52 + colours.sun * 0.22;
      clouds.material.uniforms.uSun!.value = colours.sun;
      (clouds.material.uniforms.uShade!.value as THREE.Color).copy(colours.mid).lerp(MARIAN, 0.35);
      (clouds.material.uniforms.uLit!.value as THREE.Color).copy(LINEN).lerp(colours.horizon, smooth * 0.35);

      // Contrail: the spline just behind the tern, widest near it and fading out.
      const length = 5.5 / pathLength;
      const near = ribbon.positions;
      for (let i = 0; i < RIBBON_SAMPLES; i += 1) {
        const t = i / (RIBBON_SAMPLES - 1);
        const arc = u - t * length - 0.2 / pathLength;
        arcPoint(arc, sample);
        const frameU = THREE.MathUtils.clamp(arc, 0, 1);
        path.getTangentAt(frameU, tangentNext);
        side.crossVectors(tangentNext, up).normalize();
        const w = (0.16 - t * 0.1) * (i === 0 ? 0.4 : 1);
        near[i * 6] = sample.x + side.x * w;
        near[i * 6 + 1] = sample.y - 0.12 + floatY * (1 - t);
        near[i * 6 + 2] = sample.z + side.z * w;
        near[i * 6 + 3] = sample.x - side.x * w;
        near[i * 6 + 4] = sample.y - 0.12 + floatY * (1 - t);
        near[i * 6 + 5] = sample.z - side.z * w;
      }
      ribbon.geometry.attributes.position!.needsUpdate = true;
      ribbon.material.uniforms.uAlpha!.value = THREE.MathUtils.smoothstep(turn, 0.22, 0.7);

      renderer.render(scene, camera);
      framesDrawn += 1;
      if (framesDrawn === 4) readyRef.current?.();
    };
    io.observe(root);
    renderer.compile(scene, camera);
    kick();

    return () => {
      cancelled = true;
      if (raf) cancelAnimationFrame(raf);
      observer.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", onPointer);
      tern.dispose();
      clouds.dispose();
      ribbon.geometry.dispose();
      ribbon.material.dispose();
      sky.geometry.dispose();
      sky.material.dispose();
      cloudAtlas.dispose();
      skyNoise.dispose();
      skyEnv.dispose();
      scene.environment = null;
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
    }

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafWait);
      if (window.cancelIdleCallback && idleId) window.cancelIdleCallback(idleId);
      else if (idleId) window.clearTimeout(idleId);
      teardown?.();
    };
  }, [progress]);

  return <div ref={host} className="tf-canvas" role="img" aria-label={ariaLabel} />;
}

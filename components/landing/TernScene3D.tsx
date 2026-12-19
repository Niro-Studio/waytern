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

type WingFlex = { geometry: THREE.BufferGeometry; base: Float32Array; side: 1 | -1 };
type TernRig = {
  root: THREE.Group;
  model: THREE.Group;
  head: THREE.Group;
  tailPivot: THREE.Group;
  wingPivots: THREE.Group[];
  foldedWings: THREE.Group;
  legs: THREE.Group;
  flex: WingFlex[];
  /** The eye that winks. Vertical scale closes it. */
  winkEye: THREE.Object3D;
  /** Cap-colored lid that closes over the winking eye. */
  winkLid: THREE.Object3D;
  dispose: () => void;
};

const BODY_Z = 0.96;
/** Radius and station of the tern fuselage, tail at y 0 and crown at y 1.84. */
const BODY_PROFILE: Array<[number, number]> = [
  [0.01, 0],
  [0.024, 0.08],
  [0.042, 0.2],
  [0.06, 0.36],
  [0.08, 0.52],
  [0.1, 0.7],
  [0.12, 0.88],
  [0.132, 1.04],
  [0.114, 1.18],
  [0.072, 1.3],
  [0.044, 1.4],
  [0.052, 1.5],
  [0.07, 1.58],
  [0.076, 1.66],
  [0.064, 1.74],
  [0.036, 1.8],
  [0.008, 1.84],
];

function radiusAt(y: number) {
  if (y <= BODY_PROFILE[0]![1]) return BODY_PROFILE[0]![0];
  for (let i = 1; i < BODY_PROFILE.length; i += 1) {
    const [r1, y1] = BODY_PROFILE[i]!;
    const [r0, y0] = BODY_PROFILE[i - 1]!;
    if (y <= y1) return THREE.MathUtils.lerp(r0, r1, (y - y0) / (y1 - y0 || 1));
  }
  return BODY_PROFILE[BODY_PROFILE.length - 1]![0];
}

const WING_SPAN = 1.85;

/** One wingbeat: a slightly longer, softer upstroke and a firmer downstroke, never a plain sine. */
const wingWave = (phase: number) => Math.sin(phase) + 0.22 * Math.sin(2 * phase + 0.8);

/**
 * Bends the wing along its span. The root leads and every point further out lags a little behind it,
 * so the tip flexes like a feather instead of the whole wing swinging as one block.
 */
function flexWing(item: WingFlex, amplitude: number, phase: number) {
  const position = item.geometry.getAttribute("position") as THREE.BufferAttribute;
  const base = item.base;
  for (let i = 0; i < position.count; i += 1) {
    const bx = base[i * 3]!;
    const by = base[i * 3 + 1]!;
    const bz = base[i * 3 + 2]!;
    const reach = Math.abs(bx);
    const u = reach / WING_SPAN;
    const angle = amplitude * (0.22 + 0.78 * Math.pow(u, 1.15)) * wingWave(phase - 1.25 * u);
    position.setXYZ(i, item.side * reach * Math.cos(angle), by + reach * Math.sin(angle), bz + u * u * 0.05 * Math.sin(phase - 0.6));
  }
  position.needsUpdate = true;
  item.geometry.computeVertexNormals();
}

const follow = (current: number, goal: number, rate: number, dt: number) => current + (goal - current) * (1 - Math.exp(-rate * dt));

/** Half-thickness of a smooth section: round at the front, sharp at the back. */
function foil(t: number) {
  const x = THREE.MathUtils.clamp(t, 0, 1);
  return 0.5 * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x * x * x - 0.1036 * x * x * x * x);
}

/** Brand colour along a wing: linen through the arm so the planform reads, Penn Blue only at the tip. */
function wingTint(u: number, chordT: number, out: THREE.Color) {
  if (u < 0.12) out.copy(SANDY).lerp(LINEN, u / 0.12);
  else if (u < 0.62) out.copy(LINEN);
  else if (u < 0.84) out.copy(LINEN).lerp(MARIAN, (u - 0.62) / 0.22);
  else out.copy(MARIAN).lerp(PENN, (u - 0.84) / 0.16);
  const leading = 1 - THREE.MathUtils.smoothstep(chordT, 0, 0.2);
  out.lerp(LINEN, leading * 0.22);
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

/** A long tern wing with a real cambered section. Root to tip along x, leading edge toward -z. */
function wingGeometry(side: 1 | -1): THREE.BufferGeometry {
  const NU = 48;
  const HALF = 14;
  const AROUND = HALF * 2;
  const span = WING_SPAN;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const tint = new THREE.Color();
  for (let iu = 0; iu <= NU; iu += 1) {
    const u = iu / NU;
    const fingers = u > 0.7 ? Math.max(0, Math.sin(((u - 0.7) / 0.3) * Math.PI * 5)) * ((u - 0.7) / 0.3) : 0;
    const chord = THREE.MathUtils.lerp(0.74, 0.045, Math.pow(u, 0.82)) * (1 - fingers * 0.72);
    // Gull arch: the arm rises, the hand eases, the tip feathers thin out.
    const lift = 0.1 * u + 0.2 * Math.sin(u * Math.PI * 0.78) - 0.05 * Math.pow(u, 2.2);
    const le = -0.2 - 0.24 * Math.pow(u, 1.15);
    const bulk = THREE.MathUtils.lerp(1.05, 0.07, Math.pow(u, 0.82)) * (1 - fingers * 0.28);
    for (let ia = 0; ia < AROUND; ia += 1) {
      const upper = ia <= HALF;
      const chordT = upper ? ia / HALF : (AROUND - ia) / HALF;
      const sign = upper ? 1 : -1;
      const half = foil(chordT) * bulk;
      positions.push(side * u * span, lift + sign * half, le + chordT * chord);
      wingTint(u, chordT, tint);
      colors.push(tint.r, tint.g, tint.b);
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
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  faceNormalsUp(geometry);
  return geometry;
}

/** Linen belly, warm breast, Marian mantle, Penn cap. Reads as an Arctic tern in the brand palette. */
function paintBody(geometry: THREE.BufferGeometry) {
  const pos = geometry.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i += 1) {
    const radial = Math.hypot(pos.getX(i), pos.getZ(i)) || 1;
    const dorsal = pos.getZ(i) / radial;
    const along = THREE.MathUtils.clamp((pos.getY(i) - 0.04) / 1.8, 0, 1);
    tmp.copy(LINEN);
    const blush = THREE.MathUtils.smoothstep(along, 0.4, 0.62) * (1 - THREE.MathUtils.smoothstep(along, 0.78, 0.9)) * THREE.MathUtils.smoothstep(-dorsal, 0.02, 0.6);
    tmp.lerp(SANDY, blush * 0.9);
    tmp.lerp(PUMPKIN, blush * blush * 0.35);
    const mantle = THREE.MathUtils.smoothstep(dorsal, 0.15, 0.8) * THREE.MathUtils.smoothstep(along, 0.2, 0.55);
    tmp.lerp(MARIAN, mantle * 0.42);
    // Cap covers the crown and stops at the eye line, so the cheeks stay linen.
    const cap = THREE.MathUtils.smoothstep(along, 0.8, 0.88) * THREE.MathUtils.smoothstep(dorsal, -0.02, 0.28);
    tmp.lerp(PENN, Math.min(1, cap * 1.2));
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
}

/** One half of the forked tail: a tapering ribbon with thickness, linen at the root and Penn at the tip. */
function streamerGeometry(): THREE.BufferGeometry {
  const rings = 16;
  const segs = 10;
  const length = 0.92;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const tmp = new THREE.Color();
  for (let i = 0; i <= rings; i += 1) {
    const t = i / rings;
    const rx = (0.055 * Math.pow(1 - t, 0.75) + 0.008) * (i === rings ? 0.25 : 1);
    const ry = rx * 0.62;
    tmp.copy(LINEN).lerp(MARIAN, Math.pow(t, 1.4) * 0.35);
    for (let s = 0; s < segs; s += 1) {
      const angle = (s / segs) * Math.PI * 2;
      positions.push(Math.cos(angle) * rx, Math.sin(angle) * ry, t * length);
      colors.push(tmp.r, tmp.g, tmp.b);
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
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** A sculpted Arctic tern: linen belly, penn cap, long sectioned wings, forked tail. Forward is -z. */
function buildTern(): TernRig {
  const root = new THREE.Group();
  const model = new THREE.Group();
  root.add(model);
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const silky = (extra: THREE.MeshPhysicalMaterialParameters) => {
    const mat = track(new THREE.MeshPhysicalMaterial({
      roughness: 0.56,
      metalness: 0,
      sheen: 0.28,
      sheenRoughness: 0.55,
      sheenColor: LINEN,
      clearcoat: 0.05,
      clearcoatRoughness: 0.4,
      ...extra,
    }));
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `float fres = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.5);
         outgoingLight += vec3(0.98, 0.9, 0.84) * fres * 0.08;
         #include <opaque_fragment>`,
      );
    };
    return mat;
  };
  const feather = silky({ vertexColors: true, emissive: LINEN, emissiveIntensity: 0.02 });
  const wingMaterial = silky({ vertexColors: true, emissive: LINEN, emissiveIntensity: 0.03, side: THREE.DoubleSide });
  const beakMat = track(new THREE.MeshPhysicalMaterial({ color: PUMPKIN, roughness: 0.38, metalness: 0.02, sheen: 0.4, sheenColor: SANDY, sheenRoughness: 0.5, clearcoat: 0.12, clearcoatRoughness: 0.35, emissive: PUMPKIN, emissiveIntensity: 0.08 }));
  const eyeMat = track(new THREE.MeshPhysicalMaterial({ color: "#05060f", roughness: 0.12, metalness: 0.02, clearcoat: 0.6, clearcoatRoughness: 0.15 }));
  const glintMat = track(new THREE.MeshBasicMaterial({ color: "#fffaf6" }));
  const lidMat = track(new THREE.MeshPhysicalMaterial({ color: PENN, roughness: 0.5, metalness: 0, sheen: 0.35, sheenColor: LINEN, sheenRoughness: 0.5, side: THREE.DoubleSide }));

  // Tern fuselage: tapered rump, fuller breast, pinched neck, rounded head. Laid along -z.
  const profile = BODY_PROFILE.map(([r, y]) => new THREE.Vector2(r, y));
  const bodyGeometry = track(new THREE.LatheGeometry(profile, 64));
  const bodyPos = bodyGeometry.getAttribute("position");
  for (let i = 0; i < bodyPos.count; i += 1) {
    const y = bodyPos.getY(i);
    const z = bodyPos.getZ(i);
    const along = y / 1.84;
    // Fuller breast below, a slight arch along the back. Not a straight tube.
    if (z < 0 && along > 0.42 && along < 0.72) bodyPos.setZ(i, z * 1.14);
    if (z > 0 && along > 0.32 && along < 0.78) bodyPos.setZ(i, z * 1.08);
  }
  bodyGeometry.computeVertexNormals();
  paintBody(bodyGeometry);
  const body = new THREE.Mesh(bodyGeometry, feather);
  body.rotation.x = -Math.PI / 2;
  body.position.z = BODY_Z;
  model.add(body);

  // Eyes ride this pivot. The beak stays on the skull so a wink cannot pull it loose.
  const head = new THREE.Group();
  head.position.set(0, 0, -0.58);
  model.add(head);

  const mandible = (length: number, thick: number) => {
    const pts = [
      [thick, 0],
      [thick * 0.92, length * 0.12],
      [thick * 0.55, length * 0.48],
      [thick * 0.18, length * 0.8],
      [0.001, length],
    ].map(([r, y]) => new THREE.Vector2(r!, y!));
    const mesh = new THREE.Mesh(track(new THREE.LatheGeometry(pts, 20)), beakMat);
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
  };
  const tipZ = BODY_Z - 1.84;
  const upper = mandible(0.32, 0.018);
  // Base overlaps the forehead so the beak grows out of the skull.
  upper.position.set(0, 0.006, tipZ + 0.05);
  const lower = mandible(0.24, 0.011);
  lower.position.set(0, -0.01, tipZ + 0.055);
  model.add(upper, lower);

  // Eye center sits on the skull surface, so half the glossy dome stays visible.
  const eyeY = 1.64;
  const eyeRadius = radiusAt(eyeY);
  const eyeGeo = track(new THREE.SphereGeometry(0.024, 24, 18));
  const glintGeo = track(new THREE.SphereGeometry(0.007, 10, 8));
  const lidGeo = track(new THREE.SphereGeometry(0.026, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.48));
  let winkEye: THREE.Object3D | null = null;
  let winkLid: THREE.Object3D | null = null;
  for (const side of [1, -1] as const) {
    const pivot = new THREE.Group();
    const modelX = side * eyeRadius;
    const modelY = -0.006;
    const modelZ = BODY_Z - eyeY;
    pivot.position.set(modelX - head.position.x, modelY - head.position.y, modelZ - head.position.z);
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    const glint = new THREE.Mesh(glintGeo, glintMat);
    glint.position.set(side * 0.012, 0.007, -0.016);
    eye.add(glint);
    pivot.add(eye);
    head.add(pivot);
    if (side === -1) {
      const lid = new THREE.Mesh(lidGeo, lidMat);
      lid.rotation.x = -0.2;
      pivot.add(lid);
      winkEye = eye;
      winkLid = lid;
    }
  }

  const flex: WingFlex[] = [];
  const wingPivots: THREE.Group[] = [];
  for (const side of [1, -1] as const) {
    const geometry = track(wingGeometry(side));
    flex.push({ geometry, base: Float32Array.from((geometry.getAttribute("position") as THREE.BufferAttribute).array), side });
    const wing = new THREE.Mesh(geometry, wingMaterial);
    wing.position.set(0, 0.04, -0.16);
    const pivot = new THREE.Group();
    pivot.add(wing);
    model.add(pivot);
    wingPivots.push(pivot);
  }

  // Perched wings lie along the back. The spread wings take over as the bird lifts off.
  const foldedWings = new THREE.Group();
  for (const side of [1, -1] as const) {
    const geo = track(new THREE.BoxGeometry(0.07, 0.018, 1.05, 1, 1, 6));
    const pos = geo.getAttribute("position");
    for (let i = 0; i < pos.count; i += 1) {
      const z = pos.getZ(i);
      const taper = THREE.MathUtils.clamp(1 - (z + 0.52) / 1.05, 0.18, 1);
      pos.setX(i, pos.getX(i) * taper);
      pos.setY(i, pos.getY(i) * taper);
    }
    geo.computeVertexNormals();
    const wing = new THREE.Mesh(geo, wingMaterial);
    wing.position.set(side * 0.1, 0.045, 0.28);
    wing.rotation.y = side * 0.04;
    foldedWings.add(wing);
  }
  model.add(foldedWings);

  // Pivot sits inside the rump so the streamers leave the body with no gap.
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.01, BODY_Z - 0.16);
  for (const side of [1, -1] as const) {
    const streamer = new THREE.Mesh(track(streamerGeometry()), feather);
    streamer.position.set(side * 0.028, -0.01, 0.02);
    streamer.rotation.y = side * 0.22;
    streamer.rotation.x = -0.04;
    tailPivot.add(streamer);
  }
  model.add(tailPivot);

  const legs = new THREE.Group();
  const legMat = beakMat;
  for (const side of [1, -1] as const) {
    const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.012, 0.016, 0.16, 8)), legMat);
    leg.position.set(side * 0.045, -0.16, 0.02);
    const foot = new THREE.Mesh(track(new THREE.SphereGeometry(0.028, 10, 8)), legMat);
    foot.scale.set(1.3, 0.35, 1.6);
    foot.position.set(side * 0.045, -0.25, -0.01);
    legs.add(leg, foot);
  }
  model.add(legs);

  // A small warm light under the belly, still felt on the clouds below.
  const glowLight = new THREE.PointLight(PUMPKIN, 2.4, 7, 1.6);
  glowLight.position.set(0, -0.55, 0.1);
  model.add(glowLight);

  model.scale.setScalar(1.12);
  return {
    root,
    model,
    head,
    tailPivot,
    wingPivots,
    foldedWings,
    legs,
    flex,
    winkEye: winkEye ?? head,
    winkLid: winkLid ?? head,
    dispose: () => disposables.forEach((item) => item.dispose()),
  };
}

/* ------------------------------ clouds ------------------------------ */

/**
 * Soft cloud cards around the flight path. Each card is a camera-facing billboard
 * shaded with noise, so the sky reads as mist instead of a pile of balls.
 */
function buildClouds(path: THREE.CatmullRomCurve3, count = 36): { mesh: THREE.InstancedMesh; material: THREE.ShaderMaterial; dispose: () => void } {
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
    const layers = bank > 0.72 ? 4 : 6;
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
      uCam: { value: new THREE.Vector3() },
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
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.55;
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p = p * 2.05 + vec2(vSeed, 1.7);
          a *= 0.5;
        }
        return v;
      }
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float n = fbm(p * 1.7 + vSeed);
        float n2 = fbm(p * 3.1 - n);
        float body = smoothstep(1.0, 0.12, r);
        float puff = smoothstep(0.38, 0.74, n * 0.62 + n2 * 0.38);
        float alpha = body * puff * vSoft;
        alpha *= smoothstep(1.4, 7.0, vDist);
        if (alpha < 0.015) discard;
        float light = clamp(0.42 + 0.5 * p.y + 0.22 * n, 0.0, 1.0);
        vec3 col = mix(uShade, uLit, light);
        float rim = smoothstep(0.25, 0.88, r) * puff;
        col = mix(col, uWarm, rim * (0.25 + uSun * 0.75));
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

function buildSky() {
  const geometry = new THREE.SphereGeometry(140, 32, 16);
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
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p = p * 2.03 + vec2(17.1, 9.2);
          a *= 0.5;
        }
        return v;
      }
      void main() {
        vec3 d = normalize(vDir);
        float up = max(d.y, 0.0);
        vec3 c = mix(uHorizon, uMid, smoothstep(0.0, 0.22, up));
        c = mix(c, uZenith, smoothstep(0.1, 0.62, up));
        float glow = pow(max(dot(d, normalize(uSunDir)), 0.0), 5.0);
        c = mix(c, vec3(1.0, 0.62, 0.3), glow * uSun * 0.5);
        // Wispy high altitude haze: stretched fbm streaks, lit by the horizon colour.
        vec2 q = d.xz / (d.y + 0.42);
        float wisp = fbm(vec2(q.x * 0.9 + uTime, q.y * 2.6 - uTime * 0.4));
        float streak = smoothstep(0.46, 0.86, wisp) * smoothstep(0.04, 0.4, d.y) * (1.0 - smoothstep(0.75, 1.0, d.y));
        c = mix(c, mix(uHorizon, vec3(1.0, 0.93, 0.88), 0.5), streak * 0.3);
        // Soft tonal mottling so no part of the sky is a flat gradient.
        c *= 0.94 + 0.12 * fbm(q * 1.4 + 4.0);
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

/** Weathered coastal rock with a flattened perch. Noise keeps the silhouette from reading as a ball or a box. */
function buildRock(): { mesh: THREE.Mesh; dispose: () => void } {
  const geometry = new THREE.IcosahedronGeometry(1.05, 5);
  const pos = geometry.getAttribute("position");
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = Math.sin(x * 2.4 + z * 1.8) * 0.16 + Math.sin(y * 3.3 - x * 2.1) * 0.1 + Math.sin(z * 5.1 + y) * 0.05;
    let ny = y * 0.55 + n * 0.7;
    if (ny > 0.22) ny = 0.22 + (ny - 0.22) * 0.22;
    if (ny < -0.28) ny = -0.28;
    pos.setXYZ(i, x * (1.25 + n), ny, z * (1.05 + n * 0.5));
  }
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: "#7d7890", roughness: 0.94, metalness: 0.01, emissive: "#3a3558", emissiveIntensity: 0.06 });
  const mesh = new THREE.Mesh(geometry, material);
  return {
    mesh,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}

/** A calm, muted sea. The sky stays the subject; the water is only a soft band at the horizon. */
function buildSea(): { mesh: THREE.Mesh; material: THREE.ShaderMaterial; dispose: () => void } {
  const geometry = new THREE.PlaneGeometry(420, 420, 1, 1);
    const material = new THREE.ShaderMaterial({
    toneMapped: true,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uFade: { value: 1 },
      uDeep: { value: new THREE.Color("#6d7394") },
      uHorizon: { value: new THREE.Color("#9aa0b8") },
      uCam: { value: new THREE.Vector3() },
    },
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      varying vec3 vWorld;
      uniform float uTime;
      uniform float uFade;
      uniform vec3 uDeep;
      uniform vec3 uHorizon;
      uniform vec3 uCam;
      void main() {
        float ripple = sin(vWorld.x * 0.35 + uTime * 0.4) * sin(vWorld.z * 0.28 - uTime * 0.25);
        float dist = length(vWorld.xz - uCam.xz);
        float haze = smoothstep(8.0, 55.0, dist);
        vec3 col = mix(uDeep, uHorizon, haze);
        col += ripple * 0.018;
        gl_FragColor = vec4(col, uFade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  return {
    mesh,
    material,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}

/**
 * A third person chase flight: the camera sits behind and above the tern while it flies a winding spline into depth,
 * between and past volumetric style clouds. Scroll progress (0..1) moves the tern along the spline.
 * The renderer pauses when the scene is off screen or the tab is hidden, and pixel ratio is capped at 2.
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
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    } catch {
      failRef.current();
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;
    // Full device resolution up to 2x on every screen, so the bird and the clouds stay crisp on phones too.
    const pixelRatio = () => Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pixelRatio());
    renderer.domElement.style.cssText = "display:block;width:100%;height:100%";
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(MARIAN.clone(), 0.012);
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 320);
    const path = buildPath();
    const pathLength = path.getLength();

    const sky = buildSky();
    scene.add(sky.mesh);

    const hemi = new THREE.HemisphereLight(LINEN, MARIAN, 0.82);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff4ea, 1.55);
    key.position.set(3.2, 5.5, 2.4);
    scene.add(key);
    const fill = new THREE.DirectionalLight(MARIAN, 0.38);
    fill.position.set(-5, 1.2, -4);
    scene.add(fill);
    const viewFill = new THREE.DirectionalLight(LINEN, 0.95);
    viewFill.position.set(-1.6, 2.2, 8);
    scene.add(viewFill);
    const edge = new THREE.DirectionalLight(SANDY, 0.42);
    edge.position.set(6, 1.4, -2);
    scene.add(edge);

    const tern = buildTern();
    scene.add(tern.root);
    const bank = new THREE.Group();
    tern.root.remove(tern.model);
    bank.add(tern.model);
    tern.root.add(bank);
    // Model forward is -z and lookAt aims +z, so yaw PI flies away from the camera.
    // Scroll 0 starts near yaw 0 instead: the face points back at the visitor.

    const lite = window.innerWidth < 768;
    const clouds = buildClouds(path, lite ? 16 : 34);
    scene.add(clouds.mesh);
    const ribbon = buildRibbon();
    scene.add(ribbon.mesh);
    const rock = buildRock();
    scene.add(rock.mesh);
    const sea = buildSea();
    scene.add(sea.mesh);
    const perch = path.getPointAt(0.045);
    rock.mesh.position.set(perch.x, perch.y - 0.52, perch.z + 0.15);
    sea.mesh.position.set(perch.x, perch.y - 11, perch.z - 20);

    let width = 1;
    let height = 1;
    // Chase camera framing: portrait screens get a wider lens, a longer pull back and a lower tern.
    const rig = { back: 8.6, up: 2.4, drop: 1.5, portrait: false };
    const resize = () => {
      width = Math.max(1, el.clientWidth);
      height = Math.max(1, el.clientHeight);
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
    observer.observe(el);

    let visible = true;
    let tabVisible = !document.hidden;
    const io = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
    });
    io.observe(el);
    const onVisibility = () => {
      tabVisible = !document.hidden;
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
    const heading = new THREE.Vector3();
    const camGoal = new THREE.Vector3();
    let initialised = false;
    let framesDrawn = 0;
    let show = 0;
    let winkFrom = -1;
    let nextWink = 1.2;
    let last = performance.now();
    let raf = 0;
    const cover = () => document.querySelector(".intro-cover")?.getAttribute("data-phase") === "on";

    /** 0 while the tern hovers facing the visitor, 1 once the half-turn into the clouds is done. */
    const turnOf = (progressValue: number) => THREE.MathUtils.smoothstep(progressValue, 0, 0.16);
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

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!visible || !tabVisible) {
        last = now;
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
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
      const fold = 1 - THREE.MathUtils.smoothstep(smooth, 0.0, 0.12);
      const amplitude = ((reduceMotion ? 0.03 : THREE.MathUtils.lerp(0.055, 0.34, flapEnergy)) + (1 - arrive) * 0.12 + sweep * 0.46) * (1 - fold * 0.82);
      for (const item of tern.flex) flexWing(item, amplitude, wingPhase);
      tern.wingPivots.forEach((pivot, index) => {
        const side = index === 0 ? 1 : -1;
        const shrug = reduceMotion ? 0 : Math.sin(time * 1.4) * 0.03 * fold;
        // Negative yaw swings the span back along the body, toward the tail.
        pivot.rotation.y = -side * fold * (Math.PI / 2 - 0.18);
        pivot.rotation.z = -side * fold * 0.42 + shrug;
        pivot.rotation.x = fold * 0.04;
        pivot.visible = fold < 0.55;
      });
      tern.foldedWings.visible = fold > 0.35;
      const tuck = THREE.MathUtils.smoothstep(smooth, 0.02, 0.1);
      tern.legs.rotation.x = tuck * 1.15;
      tern.legs.position.y = tuck * 0.08;
      tern.legs.visible = tuck < 0.98;

      const lift = reduceMotion ? 0 : -wingWave(wingPhase - 0.45) * 0.045 * flapEnergy;
      const floatY = (reduceMotion ? 0 : Math.sin(time * 1.05) * 0.05 * (1 - 0.4 * flapEnergy)) + lift;
      tern.root.position.set(ternPosition.x, ternPosition.y + floatY, ternPosition.z);
      side.crossVectors(heading, up).normalize();
      tern.root.position.y += (1 - arrive) * (1 - turn) * -0.08;
      ahead.copy(tern.root.position).add(heading);
      tern.root.lookAt(ahead);
      const faceYaw = THREE.MathUtils.lerp(0.85, 0.28, arrive);
      tern.model.rotation.y = THREE.MathUtils.lerp(faceYaw, Math.PI, turn);

      // Bank into each turn with a soft spring, and pitch with the climb.
      // The opening half-turn adds its own roll and a small nose-up, then hands back to the path.
      cross.crossVectors(tangent, tangentNext);
      const bankGoal = THREE.MathUtils.clamp(-cross.y * 70, -0.65, 0.65) + (reduceMotion ? 0 : Math.sin(time * 0.8) * 0.03 * cruise);
      bankVelocity += (18 * (bankGoal - bankAngle) - 12 * bankVelocity) * dt;
      bankAngle = THREE.MathUtils.clamp(bankAngle + bankVelocity * dt, -0.55, 0.55);
      const turnBank = reduceMotion ? 0 : Math.sin(turn * Math.PI) * 1.05;
      const hoverCalm = THREE.MathUtils.smoothstep(smooth, 0.01, 0.14);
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
      tailPitch = follow(tailPitch, pitchAngle * 0.5 + (reduceMotion ? 0 : Math.sin(wingPhase - 1.6) * 0.1 * flapEnergy), 2.2, dt);
      tern.tailPivot.rotation.y = reduceMotion ? 0 : tailYaw * (1 - fold);
      tern.tailPivot.rotation.x = reduceMotion ? 0 : tailPitch * (1 - fold);

      // Stage 1 keeps the tern in the open center. Stage 2 slides it into the gap beside the cards. Stage 3 lowers it under the hub type.
      const greet = 1 - THREE.MathUtils.smoothstep(smooth, 0, 0.16);
      const heroW = 1 - THREE.MathUtils.smoothstep(smooth, 0.16, 0.34);
      const casesW = THREE.MathUtils.smoothstep(smooth, 0.28, 0.42) * (1 - THREE.MathUtils.smoothstep(smooth, 0.56, 0.7));
      const hubW = THREE.MathUtils.smoothstep(smooth, 0.62, 0.78);
      const shift = casesW * (rig.portrait ? 0.45 : 2.3);
      const drop = heroW * (rig.portrait ? 0.35 : 0.55) + casesW * 0.45 + hubW * (rig.portrait ? 0.7 : 1.2);
      const backDist = THREE.MathUtils.lerp(rig.back, rig.portrait ? 4.6 : 3.8, greet);
      const upDist = THREE.MathUtils.lerp(rig.up, rig.portrait ? 0.15 : 0.05, greet);
      arcPoint(u - (backDist + casesW * 0.8) / pathLength, camTarget);
      camTarget.y += upDist;
      camTarget.addScaledVector(side, mouse.x * 0.45 + shift + greet * (rig.portrait ? 0.16 : 0.32));
      camTarget.y -= mouse.y * 0.25;
      lookGoal.copy(tern.root.position).addScaledVector(heading, THREE.MathUtils.lerp(2.2, 0.02, greet));
      lookGoal.y += THREE.MathUtils.lerp(rig.drop + drop, rig.portrait ? 0.35 : 0.42, greet);
      if (!initialised) {
        camera.position.copy(camTarget);
        camGoal.copy(camTarget);
        look.copy(lookGoal);
        initialised = true;
      } else {
        camGoal.lerp(camTarget, 1 - Math.exp(-dt * 9));
        camera.position.lerp(camGoal, 1 - Math.exp(-dt * 6));
        look.lerp(lookGoal, 1 - Math.exp(-dt * 7));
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
      hemi.color.copy(LINEN).lerp(colours.mid, 0.12);
      hemi.groundColor.copy(colours.horizon).lerp(LINEN, 0.5);
      key.color.copy(LINEN).lerp(SANDY, smooth * 0.85);
      key.intensity = 1.55 - smooth * 0.2;
      viewFill.intensity = THREE.MathUtils.lerp(1.15, 0.62, turn);
      clouds.material.uniforms.uSun!.value = colours.sun;
      clouds.material.uniforms.uCam!.value.copy(camera.position);
      (clouds.material.uniforms.uShade!.value as THREE.Color).copy(colours.mid).lerp(MARIAN, 0.35);
      (clouds.material.uniforms.uLit!.value as THREE.Color).copy(LINEN).lerp(colours.horizon, smooth * 0.35);
      sea.material.uniforms.uTime!.value = time;
      sea.material.uniforms.uFade!.value = 1 - THREE.MathUtils.smoothstep(smooth, 0.015, 0.07);
      sea.mesh.visible = smooth < 0.08;
      rock.mesh.visible = smooth < 0.16;
      sea.material.uniforms.uCam!.value.copy(camera.position);
      (sea.material.uniforms.uHorizon!.value as THREE.Color).copy(colours.horizon).lerp(new THREE.Color("#9aa0b8"), 0.55);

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
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", onPointer);
      tern.dispose();
      clouds.dispose();
      rock.dispose();
      sea.dispose();
      ribbon.geometry.dispose();
      ribbon.material.dispose();
      sky.geometry.dispose();
      sky.material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [progress]);

  return <div ref={host} className="tf-canvas" role="img" aria-label={ariaLabel} />;
}

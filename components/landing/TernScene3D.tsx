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
  flex: WingFlex[];
  /** The eye that winks. Vertical scale closes it. */
  winkEye: THREE.Object3D;
  /** Linen lid that drops over the winking eye. */
  winkLid: THREE.Object3D;
  dispose: () => void;
};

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

/** A long tern wing with a real section, not a flat sheet. Root to tip along x, leading edge toward -z. */
function wingGeometry(side: 1 | -1): THREE.BufferGeometry {
  const NU = 28;
  const HALF = 9;
  const AROUND = HALF * 2;
  const span = WING_SPAN;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const tint = new THREE.Color();
  for (let iu = 0; iu <= NU; iu += 1) {
    const u = iu / NU;
    const chord = THREE.MathUtils.lerp(0.82, 0.07, Math.pow(u, 0.85));
    const lift = 0.22 * Math.sin(u * Math.PI * 0.85) - 0.04 * u;
    const le = -0.18 - 0.28 * Math.pow(u, 1.25);
    const bulk = THREE.MathUtils.lerp(0.34, 0.1, u);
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
    const along = THREE.MathUtils.clamp((pos.getY(i) - 0.04) / 1.58, 0, 1);
    tmp.copy(LINEN);
    const blush = THREE.MathUtils.smoothstep(along, 0.4, 0.62) * (1 - THREE.MathUtils.smoothstep(along, 0.78, 0.9)) * THREE.MathUtils.smoothstep(-dorsal, 0.02, 0.6);
    tmp.lerp(SANDY, blush * 0.9);
    tmp.lerp(PUMPKIN, blush * blush * 0.35);
    const mantle = THREE.MathUtils.smoothstep(dorsal, 0.15, 0.8) * THREE.MathUtils.smoothstep(along, 0.2, 0.55);
    tmp.lerp(MARIAN, mantle * 0.42);
    const cap = THREE.MathUtils.smoothstep(along, 0.76, 0.9) * THREE.MathUtils.smoothstep(dorsal, 0.0, 0.62);
    tmp.lerp(PENN, cap);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
}

/** One half of the forked tail: a tapering ribbon with thickness, linen at the root and Penn at the tip. */
function streamerGeometry(): THREE.BufferGeometry {
  const rings = 12;
  const segs = 8;
  const length = 0.62;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const tmp = new THREE.Color();
  for (let i = 0; i <= rings; i += 1) {
    const t = i / rings;
    const rx = (0.055 * Math.pow(1 - t, 0.75) + 0.008) * (i === rings ? 0.25 : 1);
    const ry = rx * 0.62;
    tmp.copy(LINEN).lerp(MARIAN, Math.pow(t, 1.05));
    if (t > 0.7) tmp.lerp(PENN, (t - 0.7) / 0.3);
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

  const feather = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, emissive: LINEN, emissiveIntensity: 0.16 }));
  const wingMaterial = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, emissive: LINEN, emissiveIntensity: 0.2, side: THREE.DoubleSide }));
  const beakMat = track(new THREE.MeshStandardMaterial({ color: PUMPKIN, roughness: 0.36, metalness: 0.02, emissive: PUMPKIN, emissiveIntensity: 0.16 }));
  const eyeMat = track(new THREE.MeshStandardMaterial({ color: "#070914", roughness: 0.16, metalness: 0.04 }));
  const glintMat = track(new THREE.MeshBasicMaterial({ color: LINEN }));
  const lidMat = track(new THREE.MeshStandardMaterial({ color: LINEN, roughness: 0.62, metalness: 0, emissive: LINEN, emissiveIntensity: 0.12, side: THREE.DoubleSide }));

  // Slender body, tail at y 0 and head at y ~1.64, then laid along -z.
  const profile = [
    [0.012, 0],
    [0.048, 0.14],
    [0.1, 0.36],
    [0.158, 0.58],
    [0.198, 0.8],
    [0.2, 0.98],
    [0.15, 1.16],
    [0.112, 1.28],
    [0.14, 1.4],
    [0.118, 1.5],
    [0.07, 1.58],
    [0.02, 1.64],
  ].map(([r, y]) => new THREE.Vector2(r!, y!));
  const bodyGeometry = track(new THREE.LatheGeometry(profile, 40));
  paintBody(bodyGeometry);
  const body = new THREE.Mesh(bodyGeometry, feather);
  body.rotation.x = -Math.PI / 2;
  body.position.z = 0.78;
  model.add(body);

  // The head turns on its own pivot so the beak and eyes follow through after the body.
  const head = new THREE.Group();
  head.position.set(0, 0.02, -0.62);
  model.add(head);

  const beakProfile = [
    [0.026, 0],
    [0.024, 0.05],
    [0.016, 0.14],
    [0.008, 0.24],
    [0.002, 0.33],
  ].map(([r, y]) => new THREE.Vector2(r!, y!));
  const beakMesh = new THREE.Mesh(track(new THREE.LatheGeometry(beakProfile, 18)), beakMat);
  beakMesh.rotation.x = -Math.PI / 2;
  beakMesh.position.set(0, -0.012, -0.12);
  head.add(beakMesh);

  const eyeGeo = track(new THREE.SphereGeometry(0.034, 20, 14));
  const glintGeo = track(new THREE.SphereGeometry(0.011, 10, 8));
  // A flat linen disc in front of the eye. It rests above the eye and drops to cover it.
  const lidGeo = track(new THREE.CircleGeometry(0.038, 20));
  let winkEye: THREE.Object3D | null = null;
  let winkLid: THREE.Object3D | null = null;
  for (const side of [1, -1] as const) {
    const pivot = new THREE.Group();
    // On the linen cheek, proud of the skull, so the eye reads against the white face.
    pivot.position.set(side * 0.086, -0.006, -0.15);
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.renderOrder = 3;
    const glint = new THREE.Mesh(glintGeo, glintMat);
    glint.position.set(side * -0.01, 0.012, -0.026);
    eye.add(glint);
    pivot.add(eye);
    head.add(pivot);
    // The eye on the presented side of the 3/4 pose is the one that winks.
    if (side === 1) {
      const lid = new THREE.Mesh(lidGeo, lidMat);
      lid.renderOrder = 4;
      lid.position.set(0, 0.042, -0.04);
      lid.rotation.y = Math.PI;
      lid.scale.setScalar(0.2);
      pivot.add(lid);
      winkEye = eye;
      winkLid = lid;
    }
  }

  const flex: WingFlex[] = [];
  for (const side of [1, -1] as const) {
    const geometry = track(wingGeometry(side));
    flex.push({ geometry, base: Float32Array.from((geometry.getAttribute("position") as THREE.BufferAttribute).array), side });
    const wing = new THREE.Mesh(geometry, wingMaterial);
    wing.position.set(0, 0.05, -0.18);
    model.add(wing);
  }

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.02, 0.7);
  for (const side of [1, -1] as const) {
    const streamer = new THREE.Mesh(track(streamerGeometry()), feather);
    streamer.position.set(side * 0.035, 0, 0);
    streamer.rotation.y = side * 0.38;
    streamer.rotation.x = -0.08;
    tailPivot.add(streamer);
  }
  model.add(tailPivot);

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
    flex,
    winkEye: winkEye ?? head,
    winkLid: winkLid ?? head,
    dispose: () => disposables.forEach((item) => item.dispose()),
  };
}

/* ------------------------------ clouds ------------------------------ */

/** 40 clusters (22 on phones) of overlapping spheres around the flight path: left, right, above, below and ahead. */
function buildClouds(path: THREE.CatmullRomCurve3, count = 40): { mesh: THREE.InstancedMesh; dispose: () => void } {
  const rand = rng(11);
  const CLOUDS = count;
  const puffs: Array<{ position: THREE.Vector3; radius: number; shade: number }> = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < CLOUDS; i += 1) {
    const u = 0.025 + (i / CLOUDS) * 0.95 + rand() * 0.012;
    const point = path.getPointAt(u);
    const tangent = path.getTangentAt(u);
    const side = new THREE.Vector3().crossVectors(tangent, up).normalize();
    const size = 0.85 + rand() * 1.4;
    const extent = size * 4;
    const angle = rand() * Math.PI * 2;
    const distance = extent + 7 + rand() * 13;
    const centre = point.clone().addScaledVector(side, Math.cos(angle) * distance).addScaledVector(up, Math.sin(angle) * distance * 0.75);
    const count = 5 + Math.floor(rand() * 5);
    for (let k = 0; k < count; k += 1) {
      const spread = size * 2.1;
      const offset = new THREE.Vector3((rand() - 0.5) * 2 * spread * 1.35, (rand() - 0.35) * spread * 0.55, (rand() - 0.5) * 2 * spread);
      const base = k === 0 ? 1.5 : 0.7 + rand() * 0.75;
      puffs.push({ position: centre.clone().add(offset), radius: base * size * 1.05, shade: 0.9 + rand() * 0.1 });
    }
  }
  const geometry = new THREE.SphereGeometry(1, 24, 16);
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, emissive: LINEN, emissiveIntensity: 0.32 });
  const mesh = new THREE.InstancedMesh(geometry, material, puffs.length);
  const matrix = new THREE.Matrix4();
  const colour = new THREE.Color();
  puffs.forEach((puff, index) => {
    matrix.compose(puff.position, new THREE.Quaternion(), new THREE.Vector3(puff.radius, puff.radius * 0.88, puff.radius));
    mesh.setMatrixAt(index, matrix);
    mesh.setColorAt(index, colour.copy(LINEN).multiplyScalar(puff.shade));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  return {
    mesh,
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
    renderer.toneMapping = THREE.NoToneMapping;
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

    const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 2.3);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(2, 3, -8);
    scene.add(key);
    const fill = new THREE.DirectionalLight(MARIAN, 0.6);
    fill.position.set(-4, -2, 6);
    scene.add(fill);
    // The camera sits behind the tern, so this light is what defines the silhouette we actually see.
    const viewFill = new THREE.DirectionalLight(LINEN, 1.35);
    viewFill.position.set(-2.4, 3.4, 10);
    scene.add(viewFill);
    const edge = new THREE.DirectionalLight(SANDY, 0.55);
    edge.position.set(6.5, 1.2, 4);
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
    const clouds = buildClouds(path, lite ? 22 : 40);
    scene.add(clouds.mesh);
    const cloudMaterial = clouds.mesh.material as THREE.MeshStandardMaterial;
    const cloudTint = new THREE.Color();
    const ribbon = buildRibbon();
    scene.add(ribbon.mesh);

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
    let elapsed = 0;
    let winkFrom = -1;
    let nextWink = 1.2;
    let last = performance.now();
    let raf = 0;

    /** 0 while the tern hovers facing the visitor, 1 once the half-turn into the clouds is done. */
    const turnOf = (progressValue: number) => THREE.MathUtils.smoothstep(progressValue, 0, 0.14);
    /** One wink: a quick close, a short hold, a softer open. Returns 0..1 shut. */
    const winkShut = (started: number, nowT: number) => {
      const t = nowT - started;
      if (t < 0 || t > 0.38) return 0;
      if (t < 0.1) return THREE.MathUtils.smoothstep(t, 0, 0.1);
      if (t < 0.17) return 1;
      return 1 - THREE.MathUtils.smoothstep(t, 0.17, 0.36);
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
      elapsed += dt;
      const time = elapsed;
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

      // Wingbeat: a slow breath while hovering, then a firmer sweep through the turn and the cruise.
      const rhythm = Math.sin(time * 0.37) + 0.35 * Math.sin(time * 0.93 + 1.3);
      const cruise = THREE.MathUtils.smoothstep(turn, 0.18, 0.72);
      const energyGoal = reduceMotion
        ? 0
        : Math.max(THREE.MathUtils.smoothstep(rhythm, -0.5, 0.75) * THREE.MathUtils.lerp(0.14, 1, cruise), Math.min(1, Math.abs(smoothVelocity) * 38));
      flapEnergy = follow(flapEnergy, energyGoal, 1.6, dt);
      const sweep = reduceMotion ? 0 : Math.sin(turn * Math.PI);
      wingPhase += dt * (reduceMotion ? 0 : THREE.MathUtils.lerp(1.5, 7.2, Math.max(flapEnergy, sweep)));
      const amplitude = (reduceMotion ? 0.035 : THREE.MathUtils.lerp(0.05, 0.42, flapEnergy)) + sweep * 0.3;
      for (const item of tern.flex) flexWing(item, amplitude, wingPhase);

      // The body rises a little on each downstroke and settles in the glide, on top of a slow float.
      const lift = reduceMotion ? 0 : -wingWave(wingPhase - 0.45) * 0.05 * flapEnergy;
      const floatY = (reduceMotion ? 0 : Math.sin(time * 1.1) * 0.07 * (1 - 0.45 * flapEnergy)) + lift;
      tern.root.position.set(ternPosition.x, ternPosition.y + floatY, ternPosition.z);
      ahead.copy(tern.root.position).add(heading);
      tern.root.lookAt(ahead);
      // Slight 3/4 toward the visitor, then a smooth half-turn onto the spline heading.
      tern.model.rotation.y = THREE.MathUtils.lerp(0.4, Math.PI, turn);

      // Bank into each turn with a soft spring, and pitch with the climb.
      // The opening half-turn adds its own roll and a small nose-up, then hands back to the path.
      cross.crossVectors(tangent, tangentNext);
      const bankGoal = THREE.MathUtils.clamp(-cross.y * 70, -0.65, 0.65) + (reduceMotion ? 0 : Math.sin(time * 0.8) * 0.03 * cruise);
      bankVelocity += (24 * (bankGoal - bankAngle) - 9.5 * bankVelocity) * dt;
      bankAngle += bankVelocity * dt;
      const turnBank = reduceMotion ? 0 : Math.sin(turn * Math.PI) * 0.78;
      bank.rotation.z = (reduceMotion ? 0 : bankAngle) + turnBank;
      const pitchGoal = THREE.MathUtils.clamp(-heading.y * 0.9, -0.4, 0.4) + (reduceMotion ? 0 : Math.cos(wingPhase - 0.45) * 0.035 * flapEnergy);
      pitchAngle = follow(pitchAngle, pitchGoal, 4.5, dt);
      const turnPitch = reduceMotion ? 0 : Math.sin(turn * Math.PI) * 0.2;
      bank.rotation.x = pitchAngle * THREE.MathUtils.lerp(reduceMotion ? 0 : 0.12, 1, turn) + turnPitch;

      // One eye winks just after load, then again every few seconds, only while it is still looking at the visitor.
      if (!reduceMotion && facing > 0.94 && elapsed >= nextWink && elapsed - winkFrom > 0.45) {
        winkFrom = elapsed;
        nextWink = elapsed + 5;
      }
      const shut = reduceMotion ? 0 : winkShut(winkFrom, elapsed) * facing;
      tern.winkEye.scale.y = THREE.MathUtils.lerp(1, 0.05, shut);
      tern.winkLid.scale.setScalar(THREE.MathUtils.lerp(0.15, 1.15, shut));
      tern.winkLid.position.y = THREE.MathUtils.lerp(0.046, -0.002, shut);

      // Follow-through: the head lags the body and keeps looking where it is going, the tail swings the other way.
      // A small tilt rides along with the wink, then settles.
      headYaw = follow(headYaw, -bankAngle * 0.45, 3.4, dt);
      headPitch = follow(headPitch, -pitchAngle * 0.7 + (reduceMotion ? 0 : Math.sin(wingPhase - 0.9) * 0.03 * flapEnergy), 3, dt);
      tern.head.rotation.y = reduceMotion ? 0 : headYaw + sweep * 0.18;
      tern.head.rotation.x = reduceMotion ? 0 : headPitch;
      tern.head.rotation.z = reduceMotion ? 0 : -shut * 0.1;
      tailYaw = follow(tailYaw, bankAngle * 0.5, 2.6, dt);
      tailPitch = follow(tailPitch, pitchAngle * 0.5 + (reduceMotion ? 0 : Math.sin(wingPhase - 1.6) * 0.1 * flapEnergy), 2.2, dt);
      tern.tailPivot.rotation.y = reduceMotion ? 0 : tailYaw;
      tern.tailPivot.rotation.x = reduceMotion ? 0 : tailPitch;

      // Stage 1 keeps the tern in the open center. Stage 2 slides it into the gap beside the cards. Stage 3 lowers it under the hub type.
      const heroW = 1 - THREE.MathUtils.smoothstep(smooth, 0.16, 0.34);
      const casesW = THREE.MathUtils.smoothstep(smooth, 0.28, 0.42) * (1 - THREE.MathUtils.smoothstep(smooth, 0.56, 0.7));
      const hubW = THREE.MathUtils.smoothstep(smooth, 0.62, 0.78);
      const shift = casesW * (rig.portrait ? 0.45 : 2.3);
      const drop = heroW * (rig.portrait ? 1.1 : 1.85) + casesW * 0.45 + hubW * (rig.portrait ? 0.7 : 1.2);
      arcPoint(u - (rig.back + casesW * 0.8) / pathLength, camTarget);
      side.crossVectors(heading, up).normalize();
      camTarget.y += rig.up;
      camTarget.addScaledVector(side, mouse.x * 0.8 + shift);
      camTarget.y -= mouse.y * 0.4;
      lookGoal.copy(tern.root.position).addScaledVector(heading, 2.2);
      lookGoal.y += rig.drop + drop;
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
      key.color.copy(LINEN).lerp(SANDY, smooth * 0.9);
      key.intensity = 2.1 - smooth * 0.3;
      viewFill.intensity = THREE.MathUtils.lerp(2.15, 1.35, turn);
      // Clouds take the light of the hour: cool blue at first, warm sunrise at the end.
      cloudTint.copy(colours.mid).lerp(colours.horizon, smooth);
      cloudMaterial.color.copy(LINEN).lerp(cloudTint, 0.34);
      cloudMaterial.emissive.copy(colours.horizon).lerp(MARIAN, 0.45 * (1 - smooth));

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

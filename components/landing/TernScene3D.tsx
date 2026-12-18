"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import type { MotionValue } from "framer-motion";

/** Outline of the Waytern isotipo (public/isotipo-v3.svg), 147 x 121. */
const TERN_PATH =
  "M28.502 31.8592C29.7353 32.8869 32.2018 34.3943 33.8461 35.696C52.3451 50.9748 70.1588 65.7739 89.8225 79.6138C89.5484 79.2027 89.754 78.6546 89.4799 78.2435C87.63 75.0234 85.369 71.8717 83.2451 68.857C63.2389 41.4513 36.8608 19.8692 6.98847 4.04236C4.7275 2.80909 2.12395 1.02772 0 0C5.07007 0.342572 10.2087 0.274059 15.3472 0.959204C50.2211 5.54967 90.1651 18.773 109.555 50.2896C108.801 55.0171 105.444 69.6107 106.06 73.516C107.979 86.9449 131.274 82.4914 135.248 107.225L146.141 120.38C138.262 115.995 129.218 110.856 120.106 108.458C102.635 103.799 97.9072 109.966 76.5307 98.1812C72.6939 96.0573 68.1034 93.3852 65.1573 90.028C57.6892 81.4637 36.4497 44.1918 28.502 31.8592ZM128.67 104.69L126.615 100.1L120.722 96.811L123.6 102.361L128.67 104.69Z";
const SVG_W = 147;
const SVG_H = 121;
const TERN_WIDTH = 3.4;

const PENN = new THREE.Color("#0A1047");
const MARIAN = new THREE.Color("#303880");
const PUMPKIN = new THREE.Color("#FD7118");
const LINEN = new THREE.Color("#F6E9E0");
const SANDY = new THREE.Color("#FFA364");

/** Penn Blue wing, Marian Blue shoulder, Pumpkin belly: the same gradient as the logo. */
function ternColor(t: number, out: THREE.Color): THREE.Color {
  if (t < 0.3) return out.lerpColors(PENN, MARIAN, t / 0.3);
  if (t < 0.72) return out.lerpColors(MARIAN, PUMPKIN, (t - 0.3) / 0.42);
  return out.copy(PUMPKIN);
}

function buildTern(): THREE.Mesh {
  const data = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SVG_W} ${SVG_H}"><path fill-rule="evenodd" d="${TERN_PATH}"/></svg>`);
  const shapes = data.paths.flatMap((path) => SVGLoader.createShapes(path));
  const geometry = new THREE.ExtrudeGeometry(shapes, {
    depth: 7,
    bevelEnabled: true,
    bevelThickness: 2.4,
    bevelSize: 1.6,
    bevelSegments: 3,
    curveSegments: 10,
  });
  const scale = TERN_WIDTH / SVG_W;
  // SVG y points down, three y points up.
  geometry.scale(scale, -scale, scale);
  geometry.translate(-(SVG_W * scale) / 2, (SVG_H * scale) / 2, -3.5 * scale);
  geometry.computeVertexNormals();

  const position = geometry.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i) / (SVG_W * scale) + 0.5; // 0 left .. 1 right
    const y = 0.5 - position.getY(i) / (SVG_H * scale); // 0 top .. 1 bottom
    ternColor(Math.min(1, Math.max(0, x * 0.42 + y * 0.58)), tmp);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.08, side: THREE.DoubleSide });
  return new THREE.Mesh(geometry, material);
}

/** A soft puff: a few overlapping radial blobs, white on transparent. Tinted per sprite. */
function cloudTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const blobs = [
    [0.5, 0.55, 0.36],
    [0.32, 0.6, 0.26],
    [0.68, 0.6, 0.27],
    [0.45, 0.42, 0.24],
    [0.6, 0.45, 0.22],
  ];
  for (const [cx, cy, r] of blobs) {
    const gradient = ctx.createRadialGradient(cx! * size, cy! * size, 0, cx! * size, cy! * size, r! * size);
    gradient.addColorStop(0, "rgba(255,255,255,0.95)");
    gradient.addColorStop(0.55, "rgba(255,255,255,0.45)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

type Cloud = { sprite: THREE.Sprite; baseX: number; baseY: number; depth: number; drift: number; phase: number };

/** Deterministic pseudo random so the sky is the same on every load. */
function rng(seed: number) {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

const TRAIL_POINTS = 46;

/**
 * The tern flies a smooth path through layered clouds while the page scrolls.
 * progress (0..1) comes from framer-motion's useScroll. The renderer pauses when the scene is off screen
 * or the tab is hidden, and pixel ratio is capped at 2.
 */
export default function TernScene3D({ progress, onFail, ariaLabel }: { progress: MotionValue<number>; onFail: () => void; ariaLabel: string }) {
  const host = useRef<HTMLDivElement>(null);
  const failRef = useRef(onFail);
  failRef.current = onFail;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      failRef.current();
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.cssText = "display:block;width:100%;height:100%";
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80);
    camera.position.set(0, 0, 9);

    scene.add(new THREE.HemisphereLight(LINEN, SANDY, 1.25));
    const sun = new THREE.DirectionalLight(0xffffff, 2.1);
    sun.position.set(3, 5, 6);
    scene.add(sun);
    const rim = new THREE.PointLight(PUMPKIN, 28, 14, 1.6);
    rim.position.set(-2, 1, -2);
    scene.add(rim);

    // Tern
    const tern = buildTern();
    const ternRig = new THREE.Group();
    ternRig.add(tern);
    scene.add(ternRig);

    // Flight path in world space. The camera never leaves z = 9, so these are what the viewer sees.
    const path = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(2.9, 0.4, 0),
        new THREE.Vector3(0.6, 1.7, -2.2),
        new THREE.Vector3(-3.4, 2.1, -5),
        new THREE.Vector3(-1.2, 0.3, -2),
        new THREE.Vector3(2.7, -0.1, 1.3),
      ],
      false,
      "centripetal",
    );

    // Clouds: three depth bands of soft sprites, tinted Linen, Sandy Brown and a Marian Blue haze up high.
    const texture = cloudTexture();
    const clouds: Cloud[] = [];
    const rand = rng(7);
    const bands = [
      { count: 9, z: [-16, -9], scale: [9, 15], opacity: [0.35, 0.6], drift: 0.35 },
      { count: 9, z: [-8, -3], scale: [6, 10], opacity: [0.45, 0.75], drift: 0.7 },
      { count: 7, z: [-1, 4], scale: [4, 7], opacity: [0.3, 0.55], drift: 1.25 },
    ];
    for (const band of bands) {
      for (let i = 0; i < band.count; i += 1) {
        const y = (rand() - 0.5) * 9;
        const color = y > 2.4 ? MARIAN.clone().lerp(LINEN, 0.7) : y < -1.8 ? SANDY.clone().lerp(LINEN, 0.35) : LINEN.clone();
        const material = new THREE.SpriteMaterial({
          map: texture,
          color,
          transparent: true,
          depthWrite: false,
          opacity: band.opacity[0]! + rand() * (band.opacity[1]! - band.opacity[0]!),
        });
        const sprite = new THREE.Sprite(material);
        const size = band.scale[0]! + rand() * (band.scale[1]! - band.scale[0]!);
        sprite.scale.set(size, size * 0.62, 1);
        const z = band.z[0]! + rand() * (band.z[1]! - band.z[0]!);
        const x = (rand() - 0.5) * 22;
        sprite.position.set(x, y, z);
        scene.add(sprite);
        clouds.push({ sprite, baseX: x, baseY: y, depth: band.drift, phase: rand() * Math.PI * 2, drift: 0.05 + rand() * 0.08 });
      }
    }

    // Light trail: points behind the tern that fade and shrink with age.
    const trailPositions = new Float32Array(TRAIL_POINTS * 3);
    const trailAge = new Float32Array(TRAIL_POINTS);
    const trailGeometry = new THREE.BufferGeometry();
    trailGeometry.setAttribute("position", new THREE.BufferAttribute(trailPositions, 3));
    trailGeometry.setAttribute("age", new THREE.BufferAttribute(trailAge, 1));
    const trailMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uColor: { value: PUMPKIN.clone() }, uScale: { value: 1 } },
      vertexShader: `
        attribute float age;
        varying float vAge;
        uniform float uScale;
        void main() {
          vAge = age;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = (1.0 - age) * 0.9 * uScale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying float vAge;
        uniform vec3 uColor;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float soft = smoothstep(0.5, 0.0, d);
          gl_FragColor = vec4(uColor, soft * (1.0 - vAge) * 0.5);
        }`,
    });
    const trail = new THREE.Points(trailGeometry, trailMaterial);
    trail.frustumCulled = false;
    scene.add(trail);
    let trailHead = 0;
    let trailTimer = 0;
    for (let i = 0; i < TRAIL_POINTS; i += 1) trailAge[i] = 1;

    let width = 1;
    let height = 1;
    const resize = () => {
      width = Math.max(1, el.clientWidth);
      height = Math.max(1, el.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      // A narrower stage needs a wider field so the whole path stays in view.
      camera.fov = camera.aspect < 1 ? 52 : 38;
      camera.updateProjectionMatrix();
      trailMaterial.uniforms.uScale!.value = height * 0.5;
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

    let smooth = progress.get();
    let last = performance.now();
    let raf = 0;
    const point = new THREE.Vector3();
    const ahead = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const prev = new THREE.Vector3();

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!visible || !tabVisible) {
        last = now;
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const time = now / 1000;
      const target = Math.min(1, Math.max(0, progress.get()));
      smooth += (target - smooth) * Math.min(1, dt * 5);

      prev.copy(ternRig.position);
      path.getPoint(smooth, point);
      path.getPoint(Math.min(1, smooth + 0.02), ahead);
      tangent.subVectors(ahead, point);

      // Glide: a slow bob plus a small drift on top of the scroll path.
      const bob = Math.sin(time * 1.3) * 0.09;
      ternRig.position.set(point.x + Math.sin(time * 0.7) * 0.05, point.y + bob, point.z);
      const lateral = (ternRig.position.x - prev.x) / Math.max(dt, 0.001);
      const vertical = (ternRig.position.y - prev.y) / Math.max(dt, 0.001);
      // Banking follows how fast the tern turns, with a gentle idle sway.
      const bank = THREE.MathUtils.clamp(-lateral * 0.06, -0.55, 0.55) + Math.sin(time * 0.9) * 0.07;
      const pitch = THREE.MathUtils.clamp(vertical * 0.05, -0.3, 0.3);
      // In the last stop the tern banks forward toward the viewer.
      const forward = THREE.MathUtils.smoothstep(smooth, 0.72, 1);
      ternRig.rotation.set(
        pitch + forward * -0.28,
        THREE.MathUtils.lerp(tangent.x < 0 ? -0.35 : 0.2, -0.5, forward),
        THREE.MathUtils.lerp(bank, -0.38, forward),
      );
      const scaleBase = camera.aspect < 1 ? 0.7 : 1;
      ternRig.scale.setScalar(scaleBase * (1 + forward * 0.12));

      // Camera: a slow sweep so the clouds feel like they are streaming past.
      camera.position.x = Math.sin(smooth * Math.PI) * 0.7;
      camera.position.y = (0.5 - smooth) * 0.5;
      camera.lookAt(0, 0.2 - smooth * 0.2, 0);

      for (const cloud of clouds) {
        const shift = -smooth * 9 * cloud.depth;
        cloud.sprite.position.x = cloud.baseX + shift + Math.sin(time * cloud.drift + cloud.phase) * 0.5;
        cloud.sprite.position.y = cloud.baseY + Math.cos(time * cloud.drift * 0.8 + cloud.phase) * 0.12;
      }
      rim.position.set(ternRig.position.x - 2, ternRig.position.y + 1, ternRig.position.z - 2);

      // Trail: drop a point every few frames, age them all.
      trailTimer += dt;
      if (trailTimer > 0.018) {
        trailTimer = 0;
        trailPositions[trailHead * 3] = ternRig.position.x - 0.5;
        trailPositions[trailHead * 3 + 1] = ternRig.position.y + 0.1;
        trailPositions[trailHead * 3 + 2] = ternRig.position.z - 0.1;
        trailAge[trailHead] = 0;
        trailHead = (trailHead + 1) % TRAIL_POINTS;
      }
      for (let i = 0; i < TRAIL_POINTS; i += 1) trailAge[i] = Math.min(1, (trailAge[i] ?? 1) + dt * 0.75);
      trailGeometry.attributes.position!.needsUpdate = true;
      trailGeometry.attributes.age!.needsUpdate = true;

      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      tern.geometry.dispose();
      (tern.material as THREE.Material).dispose();
      trailGeometry.dispose();
      trailMaterial.dispose();
      texture.dispose();
      for (const cloud of clouds) (cloud.sprite.material as THREE.Material).dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [progress]);

  return <div ref={host} className="tf-canvas" role="img" aria-label={ariaLabel} />;
}

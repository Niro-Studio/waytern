import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { TessellateModifier } from "three/examples/jsm/modifiers/TessellateModifier.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { SponsorSurface } from "@/lib/sponsor-surface";

/** The decal that carries the sponsor stickers. The scene paints a canvas texture onto it. */
export type Patch = { mesh: THREE.Mesh; aspect: number };
export type Model = { root: THREE.Group; patches: Patch[]; initialYaw: number };

const NAVY = 0x0a1047;
const BLUE = 0x303880;

function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void, repeat?: [number, number]): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  if (repeat) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeat[0], repeat[1]);
  }
  return texture;
}

function metal(color: number, roughness = 0.35, anisotropy = 0): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({ color, metalness: 1, roughness, anisotropy });
}

function patchMaterial(opaque: boolean): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ transparent: !opaque, roughness: 0.55, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}

function shadowed<T extends THREE.Object3D>(object: T): T {
  object.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  return object;
}

/** A plane that hugs a curved surface. `z(x, y)` gives the height of the surface at a point. */
function shell(opts: { w: number; h: number; cx: number; cy: number; angle?: number; offset: number; z: (x: number, y: number) => number; material: THREE.Material; seg?: number; back?: boolean }): THREE.Mesh {
  const seg = opts.seg ?? 28;
  const geometry = new THREE.PlaneGeometry(opts.w, opts.h, seg, seg);
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  const a = opts.angle ?? 0;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  for (let i = 0; i < pos.count; i += 1) {
    const lx = pos.getX(i);
    const ly = pos.getY(i);
    const x = opts.cx + lx * cos - ly * sin;
    const y = opts.cy + lx * sin + ly * cos;
    pos.setXYZ(i, x, y, opts.z(x, y) + opts.offset);
  }
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, opts.material);
  if (opts.back) mesh.rotation.y = Math.PI;
  return mesh;
}

/* ------------------------------ laptop ------------------------------ */
function laptop(): Model {
  const root = new THREE.Group();
  const alu = metal(0xc9ccd3, 0.34, 0.75);
  const base = new THREE.Mesh(new RoundedBoxGeometry(3.2, 0.13, 2.2, 8, 0.055), alu);
  base.position.y = 0.065;
  root.add(base);

  const keys = canvasTexture(1024, 512, (ctx) => {
    ctx.fillStyle = "#14161c";
    ctx.fillRect(0, 0, 1024, 512);
    const rows = [14, 14, 13, 12, 8];
    rows.forEach((count, r) => {
      const kw = (1000 - (count - 1) * 8) / count;
      for (let k = 0; k < count; k += 1) {
        const x = 12 + k * (kw + 8);
        const y = 14 + r * 62;
        const grad = ctx.createLinearGradient(0, y, 0, y + 52);
        grad.addColorStop(0, "#2d313c");
        grad.addColorStop(1, "#1f222a");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, count === 8 && k === 3 ? kw * 3 : kw, 52, 8);
        ctx.fill();
      }
    });
  });
  const keyboard = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.0), new THREE.MeshStandardMaterial({ map: keys, roughness: 0.6, metalness: 0.2 }));
  keyboard.rotation.x = -Math.PI / 2;
  keyboard.position.set(0, 0.1305, -0.38);
  root.add(keyboard);
  const pad = new THREE.Mesh(new RoundedBoxGeometry(1.15, 0.01, 0.72, 3, 0.02), new THREE.MeshPhysicalMaterial({ color: 0xb9bcc4, metalness: 1, roughness: 0.25 }));
  pad.position.set(0, 0.132, 0.62);
  root.add(pad);

  const hinge = new THREE.Group();
  hinge.position.set(0, 0.13, -1.06);
  hinge.rotation.x = -(108 - 90) * (Math.PI / 180);
  const lid = new THREE.Mesh(new RoundedBoxGeometry(3.2, 2.15, 0.1, 8, 0.05), alu);
  lid.position.y = 1.075;
  hinge.add(lid);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 24), metal(0x8b8f99, 0.3));
  bar.rotation.z = Math.PI / 2;
  hinge.add(bar);
  const wallpaper = canvasTexture(512, 320, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 512, 320);
    g.addColorStop(0, "#0a1047");
    g.addColorStop(0.6, "#303880");
    g.addColorStop(1, "#fd7118");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 320);
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.95, 1.95), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: wallpaper, emissiveIntensity: 0.75, roughness: 0.2 }));
  screen.position.set(0, 1.075, 0.0515);
  hinge.add(screen);

  const material = patchMaterial(false);
  const patch = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.8), material);
  patch.position.set(0, 1.075, -0.0515);
  patch.rotation.y = Math.PI;
  hinge.add(patch);
  root.add(hinge);
  shadowed(root);
  patch.castShadow = false;
  return { root, patches: [{ mesh: patch, aspect: 2.7 / 1.8 }], initialYaw: Math.PI - 0.6 };
}

/* ------------------------------ suitcase ------------------------------ */
function suitcase(): Model {
  const root = new THREE.Group();
  const shellMat = new THREE.MeshPhysicalMaterial({ color: BLUE, metalness: 0.05, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.18 });
  const body = new THREE.Mesh(new RoundedBoxGeometry(1.8, 2.6, 0.86, 12, 0.24), shellMat);
  root.add(body);
  const ribMat = new THREE.MeshPhysicalMaterial({ color: 0x252c6b, metalness: 0.05, roughness: 0.4, clearcoat: 0.6 });
  for (const side of [1, -1]) {
    for (const x of [-0.8, -0.7, 0.7, 0.8]) {
      const rib = new THREE.Mesh(new RoundedBoxGeometry(0.055, 2.15, 0.07, 3, 0.02), ribMat);
      rib.position.set(x, 0, side * 0.435);
      root.add(rib);
    }
  }

  const chrome = metal(0xb4b8c2, 0.25, 0.5);
  for (const x of [-0.5, 0.5]) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.55, 20), chrome);
    tube.position.set(x, 1.55, -0.1);
    root.add(tube);
    const sleeve = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.14, 0.16, 3, 0.04), new THREE.MeshStandardMaterial({ color: 0x14173f, roughness: 0.5 }));
    sleeve.position.set(x, 1.3, -0.1);
    root.add(sleeve);
  }
  const grip = new THREE.Mesh(new RoundedBoxGeometry(1.2, 0.14, 0.16, 4, 0.06), new THREE.MeshStandardMaterial({ color: 0x14173f, roughness: 0.6 }));
  grip.position.set(0, 1.86, -0.1);
  root.add(grip);
  const topCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.3, 1.3, 0.2), new THREE.Vector3(-0.3, 1.5, 0.2), new THREE.Vector3(0.3, 1.5, 0.2), new THREE.Vector3(0.3, 1.3, 0.2)]);
  const topHandle = new THREE.Mesh(new THREE.TubeGeometry(topCurve, 24, 0.045, 10), new THREE.MeshStandardMaterial({ color: 0x14173f, roughness: 0.55 }));
  root.add(topHandle);
  const sideHandle = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.55, 0.12, 3, 0.04), new THREE.MeshStandardMaterial({ color: 0x14173f, roughness: 0.55 }));
  sideHandle.position.set(0.94, 0.1, 0);
  root.add(sideHandle);
  for (const x of [-0.62, 0.62]) {
    for (const z of [-0.26, 0.26]) {
      const wheel = new THREE.Group();
      const fork = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.12, 0.14, 2, 0.03), new THREE.MeshStandardMaterial({ color: 0x1a1d2b, roughness: 0.5 }));
      fork.position.y = 0.04;
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 24), new THREE.MeshStandardMaterial({ color: 0x14151c, roughness: 0.85 }));
      tire.rotation.z = Math.PI / 2;
      tire.position.y = -0.06;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.09, 16), chrome);
      hub.rotation.z = Math.PI / 2;
      hub.position.y = -0.06;
      wheel.add(fork, tire, hub);
      wheel.position.set(x, -1.42, z);
      wheel.rotation.y = x * 0.5;
      root.add(wheel);
    }
  }
  const material = patchMaterial(false);
  const patch = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.3), material);
  patch.position.set(0, 0.05, 0.43 + 0.004);
  root.add(patch);
  shadowed(root);
  patch.castShadow = false;
  return { root, patches: [{ mesh: patch, aspect: 1.2 / 1.3 }], initialYaw: -0.35 };
}

/* ------------------------------ garments ------------------------------ */
type Point = [number, number];
const W = (p: Point): Point => [(p[0] - 300) / 100, -(p[1] - 200) / 100];

function garment(kind: "tshirt" | "jacket"): Model {
  const jacket = kind === "jacket";
  const outline: Point[] = jacket
    ? [[215, 32], [140, 60], [68, 150], [84, 335], [132, 340], [150, 195], [150, 368], [450, 368], [450, 195], [468, 340], [516, 335], [532, 150], [460, 60], [385, 32]]
    : [[210, 40], [150, 70], [80, 130], [125, 175], [160, 150], [160, 360], [440, 360], [440, 150], [475, 175], [520, 130], [450, 70], [390, 40]];
  const neckEnd = jacket ? W([215, 32]) : W([210, 40]);
  const neckStart = jacket ? W([385, 32]) : W([390, 40]);
  const neckDip = jacket ? W([300, 78]) : W([300, 92]);

  const shape = new THREE.Shape();
  const first = W(outline[0]!);
  shape.moveTo(first[0], first[1]);
  for (const p of outline.slice(1)) {
    const [x, y] = W(p);
    shape.lineTo(x, y);
  }
  shape.quadraticCurveTo(neckDip[0], neckDip[1], neckEnd[0], neckEnd[1]);

  const depth = jacket ? 0.6 : 0.42;
  const bevelT = 0.18;
  const bulge = jacket ? 0.36 : 0.3;
  let geometry: THREE.BufferGeometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevelT, bevelSize: 0.12, bevelSegments: 7, curveSegments: 24, steps: 1 });
  geometry.translate(0, 0, -depth / 2);
  geometry = new TessellateModifier(0.085, 7).modify(geometry);
  const zMax = depth / 2 + bevelT;
  const f = (x: number) => Math.exp(-(x * x) / (2 * 0.95 * 0.95));
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const hem = THREE.MathUtils.smoothstep(y, jacket ? -1.75 : -1.7, jacket ? -1.2 : -1.2);
    const w = Math.pow(Math.min(1, Math.abs(z) / zMax), 3);
    pos.setZ(i, z + Math.sign(z) * bulge * f(x) * (0.45 + 0.55 * hem) * w);
  }
  geometry.deleteAttribute("normal");
  geometry = mergeVertices(geometry, 1e-3);
  geometry.computeVertexNormals();

  const weave = canvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 128; i += 4) {
      ctx.fillStyle = i % 8 === 0 ? "#9a9a9a" : "#6c6c6c";
      ctx.fillRect(0, i, 128, 2);
      ctx.fillRect(i, 0, 2, 128);
    }
  }, [5, 5]);
  weave.colorSpace = THREE.NoColorSpace;
  const fabric = new THREE.MeshPhysicalMaterial({ color: jacket ? 0x1f2744 : 0x232a70, roughness: 0.93, metalness: 0, bumpMap: weave, bumpScale: 1.4, sheen: 1, sheenRoughness: 0.55, sheenColor: new THREE.Color(0x9aa3d8) });
  const root = new THREE.Group();
  root.add(new THREE.Mesh(geometry, fabric));

  const zFront = (x: number, y: number) => {
    const hem = THREE.MathUtils.smoothstep(y, jacket ? -1.75 : -1.7, jacket ? -1.2 : -1.2);
    return zMax + bulge * f(x) * (0.45 + 0.55 * hem);
  };

  const collarCurve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(neckStart[0], neckStart[1], 0), new THREE.Vector3(neckDip[0], neckDip[1] * 1.04, 0), new THREE.Vector3(neckEnd[0], neckEnd[1], 0));
  const collar = new THREE.Mesh(new THREE.TubeGeometry(collarCurve, 40, jacket ? 0.12 : 0.085, 12), new THREE.MeshStandardMaterial({ color: jacket ? 0x1b2340 : 0x252c6b, roughness: 0.9 }));
  collar.scale.z = 3.4;
  root.add(collar);

  const patchY = jacket ? -0.6 : -0.45;
  const pw = 1.7;
  const ph = jacket ? 1.35 : 1.7;
  const material = patchMaterial(false);
  const patch = shell({ w: pw, h: ph, cx: 0, cy: patchY, offset: 0.012, z: zFront, material, seg: 36 });
  root.add(patch);

  const label = canvasTexture(512, 128, (ctx) => {
    ctx.clearRect(0, 0, 512, 128);
    ctx.fillStyle = "#F6E9E0";
    ctx.font = "700 64px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("waytern", 256, 64);
  });
  const backLabel = shell({ w: 1.3, h: 0.325, cx: 0, cy: 0.55, offset: 0.012, z: zFront, material: new THREE.MeshStandardMaterial({ map: label, transparent: true, roughness: 0.8 }), back: true });
  root.add(backLabel);

  if (jacket) {
    const teeth = canvasTexture(32, 256, (ctx) => {
      ctx.fillStyle = "#8b8f99";
      ctx.fillRect(0, 0, 32, 256);
      for (let y = 0; y < 256; y += 8) {
        ctx.fillStyle = "#d8dae0";
        ctx.fillRect(y % 16 === 0 ? 2 : 18, y, 12, 5);
      }
    }, [1, 12]);
    const zipper = shell({ w: 0.08, h: 3.0, cx: 0, cy: -0.2, offset: 0.01, z: zFront, material: new THREE.MeshStandardMaterial({ map: teeth, metalness: 0.9, roughness: 0.35 }), seg: 24 });
    root.add(zipper);
    for (const side of [-1, 1]) {
      const pocket = shell({ w: 0.8, h: 0.06, cx: side * 0.82, cy: -1.15, angle: side * 0.2, offset: 0.01, z: zFront, material: new THREE.MeshStandardMaterial({ color: 0x131a33, roughness: 0.9 }), seg: 16 });
      root.add(pocket);
    }
  }
  shadowed(root);
  patch.castShadow = false;
  backLabel.castShadow = false;
  return { root, patches: [{ mesh: patch, aspect: pw / ph }], initialYaw: 0 };
}

/* ------------------------------ banner ------------------------------ */
function banner(): Model {
  const root = new THREE.Group();
  const frame = metal(0x9ea3b3, 0.3, 0.4);
  for (const x of [-2.15, 2.15]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.3, 24), frame);
    pole.position.set(x, 0.45, 0);
    root.add(pole);
    const foot = new THREE.Mesh(new RoundedBoxGeometry(1.0, 0.09, 0.75, 3, 0.03), new THREE.MeshStandardMaterial({ color: 0x20243c, roughness: 0.55, metalness: 0.4 }));
    foot.position.set(x, -1.24, 0);
    root.add(foot);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 16), frame);
    cap.position.set(x, 2.1, 0);
    root.add(cap);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 4.3, 24), frame);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 2.0, 0);
  root.add(bar);

  const fw = 4.0;
  const fh = 2.6;
  const geometry = new THREE.PlaneGeometry(fw, fh, 48, 28);
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const u = pos.getX(i) / fw + 0.5;
    const v = pos.getY(i) / fh + 0.5;
    pos.setZ(i, Math.sin(Math.PI * u) * 0.05 * (0.4 + 0.6 * v) + Math.sin(u * 9 + v * 3) * 0.004);
  }
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ roughness: 0.88, side: THREE.DoubleSide });
  const fabric = new THREE.Mesh(geometry, material);
  fabric.position.set(0, 0.62, 0);
  root.add(fabric);
  shadowed(root);
  return { root, patches: [{ mesh: fabric, aspect: fw / fh }], initialYaw: 0.25 };
}

/* ------------------------------ lanyard ------------------------------ */
function lanyard(): Model {
  const root = new THREE.Group();
  const card = new THREE.Mesh(new RoundedBoxGeometry(1.5, 2.2, 0.07, 8, 0.1), new THREE.MeshPhysicalMaterial({ color: 0xf4f5f9, roughness: 0.14, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06, transmission: 0.0 }));
  root.add(card);
  const slot = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.09, 0.03, 3, 0.04), new THREE.MeshStandardMaterial({ color: 0x1b1e30, roughness: 0.7 }));
  slot.position.set(0, 0.9, 0.034);
  root.add(slot);
  const chrome = metal(0xbfc3cc, 0.22, 0.4);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 16, 40), chrome);
  ring.position.set(0, 1.18, 0);
  root.add(ring);
  const clip = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.46, 0.06, 4, 0.04), chrome);
  clip.position.set(0, 1.48, 0);
  root.add(clip);
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.02, 12, 24), chrome);
  eye.position.set(0, 1.78, 0);
  root.add(eye);
  const ribbonMat = new THREE.MeshPhysicalMaterial({ color: BLUE, roughness: 0.5, sheen: 1, sheenRoughness: 0.4, sheenColor: new THREE.Color(0x8c96e0) });
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 1.15, 3.4, 0),
      new THREE.Vector3(side * 0.7, 2.75, 0.05),
      new THREE.Vector3(side * 0.25, 2.1, 0.02),
      new THREE.Vector3(0, 1.82, 0),
    ]);
    const strap = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.12, 10), ribbonMat);
    strap.scale.z = 0.16;
    root.add(strap);
  }
  const material = patchMaterial(true);
  const patch = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 1.5), material);
  patch.position.set(0, -0.2, 0.036);
  root.add(patch);
  shadowed(root);
  patch.castShadow = false;
  return { root, patches: [{ mesh: patch, aspect: 1.32 / 1.5 }], initialYaw: 0 };
}

export function buildModel(surface: SponsorSurface): Model {
  switch (surface) {
    case "laptop":
      return laptop();
    case "suitcase":
      return suitcase();
    case "tshirt":
      return garment("tshirt");
    case "jacket":
      return garment("jacket");
    case "banner":
      return banner();
    case "lanyard":
      return lanyard();
  }
}

export { NAVY };

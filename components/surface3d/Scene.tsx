"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { cellAt, type SponsorSurface } from "@/lib/sponsor-surface";
import { buildModel } from "./models";
import { drawPatch, loadLogo, type LogoCache, type PatchLabels, type PatchPreview, type PatchSpot } from "./patch-texture";

export type SceneProps = {
  surface: SponsorSurface;
  spots: PatchSpot[];
  selectedId: string | null;
  preview: PatchPreview;
  labels: PatchLabels;
  resetSignal: number;
  onSelect: (spotId: string) => void;
  onFail: () => void;
  ariaLabel: string;
  /** Preview only: no hover highlight, no spot selection. Dragging still rotates. */
  readOnly?: boolean;
};

const BACKGROUND = 0xf6e9e0;

export default function Scene(props: SceneProps) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef(props);
  live.current = props;
  const api = useRef<{ redraw: () => void; reset: () => void } | null>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    } catch {
      live.current.onFail();
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.touchAction = "pan-y";
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(BACKGROUND);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    scene.environmentIntensity = 0.7;

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);

    const model = buildModel(live.current.surface);
    const pivot = new THREE.Group();
    pivot.add(model.root);
    scene.add(pivot);

    // Center the model on the origin and size the camera from its bounding sphere.
    const box = new THREE.Box3().setFromObject(model.root);
    const center = box.getCenter(new THREE.Vector3());
    model.root.position.sub(center);
    const size = box.getSize(new THREE.Vector3());
    const radius = Math.max(size.x, size.y, size.z) * 0.5 * Math.SQRT2;
    const floorY = -size.y / 2 - 0.001;

    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(radius * 1.2, radius * 2.2, radius * 1.4);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 6;
    key.shadow.bias = -0.0005;
    const sc = key.shadow.camera;
    sc.left = sc.bottom = -radius * 1.6;
    sc.right = sc.top = radius * 1.6;
    sc.near = 0.1;
    sc.far = radius * 8;
    const fillLight = new THREE.DirectionalLight(0xfff1e6, 0.7);
    fillLight.position.set(-radius * 2, radius * 0.8, radius);
    const rim = new THREE.DirectionalLight(0xcfd6ff, 1.1);
    rim.position.set(0, radius * 1.2, -radius * 2.2);
    scene.add(key, fillLight, rim, new THREE.HemisphereLight(0xffffff, 0xe9d6c8, 0.35));

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(radius * 12, radius * 12), new THREE.ShadowMaterial({ opacity: 0.22 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = floorY;
    floor.receiveShadow = true;
    scene.add(floor);

    // Sticker textures.
    const logos: LogoCache = new Map();
    const textures: THREE.CanvasTexture[] = [];
    const patches = model.patches.map((patch) => {
      const canvas = document.createElement("canvas");
      canvas.width = 1024;
      canvas.height = Math.round(1024 / patch.aspect);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      const material = patch.mesh.material as THREE.MeshStandardMaterial;
      material.map = texture;
      material.needsUpdate = true;
      textures.push(texture);
      return { canvas, texture, mesh: patch.mesh };
    });

    let hoverId: string | null = null;
    function redraw() {
      const p = live.current;
      for (const patch of patches) {
        for (const spot of p.spots) if (spot.sponsor?.logoUrl) loadLogo(logos, spot.sponsor.logoUrl, redraw);
        if (p.preview?.logoUrl) loadLogo(logos, p.preview.logoUrl, redraw);
        drawPatch(patch.canvas, { surface: p.surface, spots: p.spots, selectedId: p.selectedId, hoverId, preview: p.preview, labels: p.labels, logos, onLogo: redraw });
        patch.texture.needsUpdate = true;
      }
      dirty = true;
    }

    // Turntable state.
    const view = { yaw: model.initialYaw, pitch: 0.2, dist: radius * 3.1 };
    const rest = { yaw: model.initialYaw, pitch: 0.2 };
    let yawVel = 0;
    let target: { yaw: number; pitch: number } | null = null;
    let dragging = false;
    let lastInteraction = -1e9;
    let dirty = true;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function place() {
      pivot.rotation.y = view.yaw;
      const d = view.dist;
      camera.position.set(0, Math.sin(view.pitch) * d, Math.cos(view.pitch) * d);
      camera.lookAt(0, 0, 0);
    }

    function resize() {
      const w = Math.max(1, el!.clientWidth);
      const h = Math.max(1, el!.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // Fit the bounding sphere in both axes.
      const vFov = THREE.MathUtils.degToRad(camera.fov);
      const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
      view.dist = (radius * 0.86) / Math.sin(Math.min(vFov, hFov) / 2);
      camera.updateProjectionMatrix();
      dirty = true;
    }
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    // Pointer interaction.
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let pointer: { id: number; x: number; y: number; startX: number; startY: number; moved: boolean; time: number } | null = null;

    function pick(clientX: number, clientY: number): string | null {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      pivot.updateMatrixWorld(true);
      const hits = raycaster.intersectObjects(patches.map((p) => p.mesh), false);
      const hit = hits[0];
      if (!hit || !hit.uv) return null;
      const index = cellAt(hit.uv.x, 1 - hit.uv.y, live.current.spots.length);
      return index === null ? null : (live.current.spots[index]?.id ?? null);
    }

    const canvas = renderer.domElement;
    function down(e: PointerEvent) {
      pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: false, time: performance.now() };
      dragging = true;
      yawVel = 0;
      target = null;
      lastInteraction = performance.now();
      canvas.setPointerCapture(e.pointerId);
    }
    function move(e: PointerEvent) {
      if (pointer && e.pointerId === pointer.id) {
        const dx = e.clientX - pointer.x;
        const dy = e.clientY - pointer.y;
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        if (Math.hypot(e.clientX - pointer.startX, e.clientY - pointer.startY) > 6) pointer.moved = true;
        view.yaw += dx * 0.011;
        view.pitch = THREE.MathUtils.clamp(view.pitch + dy * 0.006, 0.02, 0.75);
        yawVel = dx * 0.011 * 60;
        lastInteraction = performance.now();
        dirty = true;
      } else if (e.pointerType === "mouse" && !live.current.readOnly) {
        const id = pick(e.clientX, e.clientY);
        const spot = id ? live.current.spots.find((s) => s.id === id) : null;
        const next = spot && spot.status === "available" ? id : null;
        canvas.style.cursor = next ? "pointer" : "grab";
        if (next !== hoverId) {
          hoverId = next;
          redraw();
        }
      }
    }
    function up(e: PointerEvent) {
      if (!pointer || e.pointerId !== pointer.id) return;
      const wasTap = !pointer.moved;
      if (wasTap) yawVel = 0;
      dragging = false;
      lastInteraction = performance.now();
      if (wasTap && !live.current.readOnly) {
        const id = pick(e.clientX, e.clientY);
        const spot = id ? live.current.spots.find((s) => s.id === id) : null;
        if (spot && spot.status === "available") live.current.onSelect(spot.id);
      }
      pointer = null;
    }
    function leave() {
      if (hoverId) {
        hoverId = null;
        redraw();
      }
    }
    canvas.style.cursor = "grab";
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("pointerleave", leave);

    function onLost(e: Event) {
      e.preventDefault();
      live.current.onFail();
    }
    canvas.addEventListener("webglcontextlost", onLost);

    api.current = {
      redraw,
      reset: () => {
        target = { yaw: Math.round((view.yaw - rest.yaw) / (Math.PI * 2)) * Math.PI * 2 + rest.yaw, pitch: rest.pitch };
        yawVel = 0;
        lastInteraction = performance.now();
      },
    };

    // Render loop, paused when off screen or hidden.
    let visible = true;
    const io = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
    });
    io.observe(el);
    let raf = 0;
    let last = performance.now();
    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!visible || document.hidden) return;
      if (target) {
        const k = 1 - Math.pow(0.001, dt);
        view.yaw += (target.yaw - view.yaw) * k;
        view.pitch += (target.pitch - view.pitch) * k;
        if (Math.abs(target.yaw - view.yaw) < 0.002 && Math.abs(target.pitch - view.pitch) < 0.002) target = null;
        dirty = true;
      } else if (!dragging) {
        if (Math.abs(yawVel) > 0.01) {
          view.yaw += yawVel * dt;
          yawVel *= Math.pow(0.94, dt * 60);
          dirty = true;
        } else if (!reduce && now - lastInteraction > 1800) {
          view.yaw += 0.22 * dt;
          dirty = true;
        }
      }
      if (!dirty) return;
      dirty = false;
      place();
      renderer.render(scene, camera);
    }
    redraw();
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("webglcontextlost", onLost);
      api.current = null;
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          for (const value of Object.values(m)) if (value instanceof THREE.Texture) value.dispose();
          m.dispose();
        }
      });
      for (const texture of textures) texture.dispose();
      envTexture.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
    // The scene is rebuilt only when the surface changes; everything else flows through refs.
  }, [props.surface]);

  useEffect(() => {
    api.current?.redraw();
  }, [props.spots, props.selectedId, props.preview, props.labels]);

  useEffect(() => {
    if (props.resetSignal > 0) api.current?.reset();
  }, [props.resetSignal]);

  return <div ref={host} className="ss3d-canvas" role="img" aria-label={props.ariaLabel} />;
}

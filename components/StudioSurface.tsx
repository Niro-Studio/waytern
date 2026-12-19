"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { fill, useI18n } from "@/components/I18n";
import type { Preview, SurfaceSpot } from "@/components/SponsorSurface";
import { isDisplayableImage } from "@/lib/image-url";
import { initials } from "@/lib/present";
import {
  SAFE_AREA,
  SURFACE_PHOTO,
  clampSlot,
  defaultLayout,
  MIN_SLOT,
  nudgeSlot,
  resizeSlot,
  resolveLayout,
  snapSlot,
  tiltFor,
  type Cell,
  type SnapGuide,
  type SponsorSurface as Surface,
} from "@/lib/sponsor-surface";
import { shortAddress } from "@/lib/stellar/addresses";

const FUNDED = ["funded", "approved", "disbursed"];

type Drag =
  | { kind: "move"; index: number; startX: number; startY: number; origin: Cell }
  | { kind: "resize"; index: number; startX: number; startY: number; origin: Cell };

export function StudioSurface({
  surface,
  spots,
  layout,
  selectedId,
  preview,
  interactive = false,
  editable = false,
  compact = false,
  onSelect,
  onLayoutChange,
}: {
  surface: Surface;
  spots: SurfaceSpot[];
  layout?: Cell[] | null;
  selectedId?: string | null;
  preview?: Preview;
  interactive?: boolean;
  editable?: boolean;
  compact?: boolean;
  onSelect?: (id: string) => void;
  onLayoutChange?: (next: Cell[] | null) => void;
}) {
  const { t } = useI18n();
  const s = t.surface;
  const photo = SURFACE_PHOTO[surface];
  const area = SAFE_AREA[surface];
  const count = spots.length;
  const resolved = useMemo(() => resolveLayout(layout, count, surface), [layout, count, surface]);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Cell[]>(resolved);
  const [active, setActive] = useState(0);
  const [guides, setGuides] = useState<SnapGuide[]>([]);
  const safeRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  useEffect(() => {
    if (!editing) setDraft(resolved);
  }, [resolved, editing]);

  const cells = editing ? draft : resolved;

  function commit(next: Cell[]) {
    setDraft(next);
    onLayoutChange?.(next);
  }

  function point(event: React.PointerEvent) {
    const box = safeRef.current?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return null;
    return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
  }

  function slotMins() {
    const box = safeRef.current?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return { minW: MIN_SLOT, minH: MIN_SLOT };
    return {
      minW: Math.min(0.72, Math.max(MIN_SLOT, 72 / box.width)),
      minH: Math.min(0.72, Math.max(MIN_SLOT, 52 / box.height)),
    };
  }

  function fitSlot(slot: Cell) {
    const { minW, minH } = slotMins();
    return clampSlot(slot, minW, minH);
  }

  function onPointerMove(event: React.PointerEvent) {
    const current = drag.current;
    const at = point(event);
    if (!current || !at) return;
    const dx = at.x - current.startX;
    const dy = at.y - current.startY;
    const others = draft.filter((_, index) => index !== current.index);
    if (current.kind === "move") {
      const moved = fitSlot({ ...current.origin, x: current.origin.x + dx, y: current.origin.y + dy });
      const snapped = snapSlot(moved, others);
      snapped.slot = fitSlot(snapped.slot);
      setGuides(snapped.guides);
      setDraft((list) => {
        const next = list.map((cell, index) => (index === current.index ? snapped.slot : cell));
        draftRef.current = next;
        return next;
      });
    } else {
      const resized = fitSlot(resizeSlot(current.origin, dx, dy));
      const snapped = snapSlot(resized, others);
      setGuides(snapped.guides);
      setDraft((list) => {
        const next = list.map((cell, index) => (index === current.index ? fitSlot({ ...snapped.slot, x: current.origin.x, y: current.origin.y }) : cell));
        draftRef.current = next;
        return next;
      });
    }
  }

  function endDrag() {
    if (!drag.current) return;
    drag.current = null;
    setGuides([]);
    onLayoutChange?.(draftRef.current);
  }

  function startEdit() {
    setDraft(resolved);
    setActive(0);
    setEditing(true);
  }

  function finishEdit() {
    setEditing(false);
    setGuides([]);
    onLayoutChange?.(draft);
  }

  function resetLayout() {
    const next = defaultLayout(count, surface);
    setDraft(next);
    onLayoutChange?.(null);
  }

  function onKey(event: React.KeyboardEvent) {
    if (!editing) return;
    const step = event.shiftKey ? 0.04 : 0.01;
    let dx = 0;
    let dy = 0;
    if (event.key === "ArrowLeft") dx = -step;
    else if (event.key === "ArrowRight") dx = step;
    else if (event.key === "ArrowUp") dy = -step;
    else if (event.key === "ArrowDown") dy = step;
    else return;
    event.preventDefault();
    const next = draft.map((cell, index) => (index === active ? fitSlot(nudgeSlot(cell, dx, dy)) : cell));
    commit(next);
  }

  return (
    <div className={`studio${compact ? " is-compact" : ""}${editing ? " is-editing" : ""}`}>
      {editable ? (
        <div className="studio-bar">
          {editing ? (
            <>
              <button type="button" className="btn secondary sm" onClick={resetLayout}>{s.resetLayout}</button>
              <button type="button" className="btn primary sm" onClick={finishEdit}>{s.doneLayout}</button>
            </>
          ) : (
            <button type="button" className="btn secondary sm" onClick={startEdit}>{s.editLayout}</button>
          )}
          {editing ? <p className="studio-hint">{s.editHint}</p> : <p className="studio-hint">{s.livePreview}</p>}
        </div>
      ) : compact ? (
        <p className="studio-hint">{s.livePreview}</p>
      ) : null}
      <div
        className={`studio-stage studio-${surface}`}
        style={{ aspectRatio: `${photo.width} / ${photo.height}` }}
        onKeyDown={onKey}
      >
        <picture>
          <source srcSet={photo.src} type="image/webp" />
          <img src={photo.fallback} alt="" width={photo.width} height={photo.height} draggable={false} />
        </picture>
        <div
          className="studio-safe"
          ref={safeRef}
          style={{ left: `${area.x}%`, top: `${area.y}%`, width: `${area.w}%`, height: `${area.h}%` }}
          onPointerMove={editing ? onPointerMove : undefined}
          onPointerUp={editing ? endDrag : undefined}
          onPointerCancel={editing ? endDrag : undefined}
        >
          {editing
            ? guides.map((guide, index) => (
                <i key={`${guide.axis}-${guide.at}-${index}`} className={`studio-guide is-${guide.axis}`} style={guide.axis === "x" ? { left: `${guide.at * 100}%` } : { top: `${guide.at * 100}%` }} />
              ))
            : null}
          {spots.map((spot, index) => {
            const cell = cells[index] ?? defaultLayout(count, surface)[index]!;
            const isFunded = FUNDED.includes(spot.status);
            const isPreview = !isFunded && spot.status === "available" && preview?.spotId === spot.id;
            const selected = selectedId === spot.id || (editing && active === index);
            const style = {
              left: `${cell.x * 100}%`,
              top: `${cell.y * 100}%`,
              width: `${cell.w * 100}%`,
              height: `${cell.h * 100}%`,
              transform: editing ? undefined : `rotate(${tiltFor(spot.id)}deg)`,
            } as React.CSSProperties;
            if (isFunded || isPreview) {
              const name = isPreview ? preview!.name : spot.sponsor?.name?.trim() || (spot.sponsor ? shortAddress(spot.sponsor.address) : "");
              const logo = isPreview ? preview!.logoUrl : spot.sponsor?.logoUrl ?? "";
              const showLogo = isDisplayableImage(logo);
              return (
                <div key={spot.id} className={`studio-sticker${isPreview ? " is-preview" : ""}${selected ? " is-selected" : ""}`} style={style} title={`${spot.name}${name ? ` · ${name}` : ""}`}>
                  {showLogo ? <img src={logo} alt={name} /> : <span className="studio-sticker-name">{name || initials(spot.name)}</span>}
                  {isPreview ? <i className="studio-tag">{s.preview}</i> : null}
                </div>
              );
            }
            if (spot.status === "pending") {
              return (
                <div key={spot.id} className={`studio-slot is-pending${selected ? " is-selected" : ""}`} style={style} title={spot.name}>
                  <b>{spot.name}</b>
                  <span>{s.reserved}</span>
                </div>
              );
            }
            if (editing) {
              return (
                <div
                  key={spot.id}
                  role="button"
                  tabIndex={0}
                  className={`studio-slot is-edit${active === index ? " is-selected is-active" : ""}`}
                  style={style}
                  onFocus={() => setActive(index)}
                  onPointerDown={(event) => {
                    event.preventDefault();
                    const at = point(event);
                    if (!at) return;
                    setActive(index);
                    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
                    drag.current = { kind: "move", index, startX: at.x, startY: at.y, origin: cell };
                  }}
                >
                  <b>{spot.name}</b>
                  <span>${spot.priceUsdc.replace(/\.00$/, "")}</span>
                  <i
                    className="studio-handle"
                    aria-hidden="true"
                    onPointerDown={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      const at = point(event);
                      if (!at) return;
                      setActive(index);
                      (event.currentTarget.parentElement as HTMLElement).setPointerCapture(event.pointerId);
                      drag.current = { kind: "resize", index, startX: at.x, startY: at.y, origin: cell };
                    }}
                  />
                </div>
              );
            }
            const body = (
              <>
                <b>{spot.name}</b>
                <span>${spot.priceUsdc.replace(/\.00$/, "")}</span>
                {interactive ? <em className="studio-pill">{fill(s.pickShort, { name: spot.name })}</em> : null}
              </>
            );
            if (!interactive) {
              return (
                <div key={spot.id} className={`studio-slot${selected ? " is-selected" : ""}`} style={style}>
                  {body}
                </div>
              );
            }
            return (
              <button
                key={spot.id}
                type="button"
                className={`studio-slot${selected ? " is-selected" : ""}`}
                style={style}
                onClick={() => onSelect?.(spot.id)}
                aria-label={fill(s.pick, { name: spot.name, price: spot.priceUsdc })}
              >
                {body}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

"use client";

import { useLayoutEffect, useRef } from "react";
import { campaignCardImageFit, predominantRgb } from "@/lib/campaign-banner";

const SAMPLE_EDGE = 48;

/** Reads a small canvas of the loaded image and returns its predominant color. */
export function sampleCampaignCoverColor(image: CanvasImageSource): string | null {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = SAMPLE_EDGE;
    canvas.height = SAMPLE_EDGE;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(image, 0, 0, SAMPLE_EDGE, SAMPLE_EDGE);
    const rgb = predominantRgb(context.getImageData(0, 0, SAMPLE_EDGE, SAMPLE_EDGE).data);
    return rgb ? `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]})` : null;
  } catch {
    return null;
  }
}

/** Sizes a campaign card image: fill when the crop is small, otherwise keep it complete. */
export function applyCampaignCardCover(image: HTMLImageElement) {
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  if (!(width > 0) || !(height > 0)) return;
  const fit = campaignCardImageFit(width, height);
  image.dataset.fit = fit;
  const host = image.parentElement;
  if (host) host.dataset.fit = fit;
  if (fit !== "contain") {
    image.style.background = "";
    host?.style.removeProperty("--cover-bg");
    return;
  }
  const color = sampleCampaignCoverColor(image);
  if (!color) return;
  image.style.background = color;
  host?.style.setProperty("--cover-bg", color);
}

/** Campaign card cover. Landscape photos fill the frame. Tall photos stay complete. */
export function CampaignCardCover({
  src,
  className,
  alt = "",
}: {
  src: string;
  className?: string;
  alt?: string;
}) {
  const image = useRef<HTMLImageElement>(null);

  useLayoutEffect(() => {
    const node = image.current;
    if (!node) return;
    const apply = () => applyCampaignCardCover(node);
    if (node.complete && node.naturalWidth > 0) apply();
    node.addEventListener("load", apply);
    return () => node.removeEventListener("load", apply);
  }, [src]);

  return <img ref={image} className={className} src={src} alt={alt} loading="lazy" />;
}

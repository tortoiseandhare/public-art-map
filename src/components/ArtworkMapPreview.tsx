"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { Map as MapboxMap } from "mapbox-gl";
import popupStyles from "@/components/MapPopup.module.css";
import type { Artwork } from "@/lib/sheet";

type Props = {
  map: MapboxMap;
  art: Artwork;
  artworks: Artwork[];
  homeQueryString: string;
  onClose: () => void;
  onSelectSlug: (slug: string) => void;
  /** Matches Mapbox popup offset tuning (narrow vs wide). */
  popupOffsetY: number;
  /** Optional: report where the arrow tip is in viewport pixels (for camera alignment). */
  onArrowTipViewport?: (pt: { x: number; y: number } | null) => void;
  /** `collection`: anchor preview in map area above `[data-collection-bottom-chrome]`. */
  anchorVariant?: "home" | "collection";
};

const PANEL = "[data-home-artwork-panel]";
const COLLECTION_MAP_VIEWPORT = "[data-collection-map-viewport]";
const COLLECTION_FLOATING_BAR = "[data-collection-floating-bar]";
const COLLECTION_BOTTOM = "[data-collection-bottom-chrome]";
const PREVIEW_MAX_CAP = 680;
/** Narrower card on collection routes so preview doesn’t fight top chrome + carousel. */
const COLLECTION_PREVIEW_MAX_CAP = 400;
const MIN_PREVIEW_PX = 200;
const VIEWPORT_MARGIN_PX = 12;

type PreviewBounds = { left: number; top: number; right: number; bottom: number };

/** Visible home/embed map band: map card, minus the list overlay or phone bottom sheet. */
function getHomeVisibleMapBounds(map: MapboxMap): PreviewBounds {
  const mapR = map.getContainer().getBoundingClientRect();
  let left = Math.max(mapR.left, VIEWPORT_MARGIN_PX);
  let top = Math.max(mapR.top, VIEWPORT_MARGIN_PX);
  let right = Math.min(mapR.right, window.innerWidth - VIEWPORT_MARGIN_PX);
  let bottom = Math.min(mapR.bottom, window.innerHeight - VIEWPORT_MARGIN_PX);

  const panel = document.querySelector<HTMLElement>(PANEL);
  if (panel) {
    const p = panel.getBoundingClientRect();
    const intersects =
      p.bottom > mapR.top &&
      p.top < mapR.bottom &&
      p.right > mapR.left &&
      p.left < mapR.right &&
      p.width > 8 &&
      p.height > 8;
    if (intersects) {
      const isSheet = p.width > Math.min(mapR.width, window.innerWidth) * 0.86;
      if (isSheet) {
        bottom = Math.min(bottom, p.top - 8);
      } else if (p.right < mapR.right - 48) {
        left = Math.max(left, p.right + 8);
      }
    }
  }

  if (right - left < 96) {
    left = Math.max(mapR.left, VIEWPORT_MARGIN_PX);
    right = Math.min(mapR.right, window.innerWidth - VIEWPORT_MARGIN_PX);
  }
  if (bottom - top < 96) {
    top = Math.max(mapR.top, VIEWPORT_MARGIN_PX);
    bottom = Math.min(mapR.bottom, window.innerHeight - VIEWPORT_MARGIN_PX);
  }
  return { left, top, right, bottom };
}

/** Visible map band on collection page (map container minus overlap from absolute floating bar). */
function getCollectionMapContentBounds():
  | { left: number; top: number; right: number; bottom: number }
  | null {
  const vp = document.querySelector<HTMLElement>(COLLECTION_MAP_VIEWPORT);
  if (!vp) return null;
  const r = vp.getBoundingClientRect();
  const bar = document.querySelector<HTMLElement>(COLLECTION_FLOATING_BAR);
  let top = r.top;
  if (bar) {
    const br = bar.getBoundingClientRect();
    top = Math.max(r.top, br.bottom + 6);
  }
  return { left: r.left, top, right: r.right, bottom: r.bottom };
}

function computeCenteredAnchorPx(
  map: MapboxMap,
  anchorVariant: "home" | "collection",
): { left: number; top: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  if (anchorVariant === "collection") {
    const b = getCollectionMapContentBounds();
    if (b) {
      const cx = (b.left + b.right) / 2;
      const cy = b.top + (b.bottom - b.top) / 2;
      return { left: cx, top: cy };
    }
    const chrome = document.querySelector<HTMLElement>(COLLECTION_BOTTOM);
    if (!chrome) return { left: vw / 2, top: vh * 0.36 };
    const topEdge = chrome.getBoundingClientRect().top;
    return { left: vw / 2, top: Math.max(56, topEdge * 0.45) };
  }

  const b = getHomeVisibleMapBounds(map);
  return { left: (b.left + b.right) / 2, top: (b.top + b.bottom) / 2 };
}

/**
 * Map container spans the full map card, but the list is a left overlay. Cap preview width
 * to the space from the list’s right edge to the right edge of the map / screen (and images).
 */
function computePreviewMaxWidthPx(
  map: MapboxMap,
  anchorVariant: "home" | "collection",
): number {
  const mapR = map.getContainer().getBoundingClientRect();
  const hPad = 20;
  const edgePad = 16;

  if (anchorVariant === "collection") {
    return Math.min(
      COLLECTION_PREVIEW_MAX_CAP,
      Math.max(MIN_PREVIEW_PX, Math.min(mapR.width, window.innerWidth) - 2 * hPad),
    );
  }

  const viewportCap = Math.max(MIN_PREVIEW_PX, window.innerWidth - 32);
  const panel = document.querySelector<HTMLElement>(PANEL);
  if (!panel) {
    return Math.min(
      PREVIEW_MAX_CAP,
      viewportCap,
      Math.max(MIN_PREVIEW_PX, Math.min(mapR.width, window.innerWidth) - 2 * hPad),
    );
  }

  const p = panel.getBoundingClientRect();
  // Mobile bottom (or top) bar that spans the map—map column is still full width of the card.
  if (p.width > Math.min(mapR.width, window.innerWidth) * 0.86) {
    return Math.min(
      PREVIEW_MAX_CAP,
      viewportCap,
      Math.max(MIN_PREVIEW_PX, Math.min(mapR.width, window.innerWidth) - 2 * hPad),
    );
  }

  const toScreen = window.innerWidth - p.right - 2 * edgePad;
  const toMap = mapR.right - p.right - edgePad;
  // Bottom sheet: panel’s right is nearly flush with the viewport; use map width.
  if (toScreen < 72) {
    return Math.min(
      PREVIEW_MAX_CAP,
      viewportCap,
      Math.max(MIN_PREVIEW_PX, Math.min(mapR.width, window.innerWidth) - 2 * hPad),
    );
  }

  const cap = Math.max(MIN_PREVIEW_PX, Math.min(toScreen, toMap, viewportCap));
  return Math.min(PREVIEW_MAX_CAP, cap);
}

function detailHrefForSlug(slug: string, homeQueryString: string) {
  const qs = homeQueryString ? homeQueryString.replace(/^\?/, "") : "";
  return qs ? `/art/${slug}?${qs}` : `/art/${slug}`;
}

export function ArtworkMapPreview({
  map,
  art,
  artworks,
  homeQueryString,
  onClose,
  onSelectSlug,
  popupOffsetY,
  onArrowTipViewport,
  anchorVariant = "home",
}: Props) {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const arrowRef = useRef<HTMLDivElement | null>(null);

  const sizeRef = useRef({ w: 0, h: 0 });
  const [pos, setPos] = useState({
    left: 0,
    top: 0,
    maxW: PREVIEW_MAX_CAP,
    maxH: PREVIEW_MAX_CAP,
  });
  const [nudge, setNudge] = useState({ x: 0, y: 0 });
  const [shown, setShown] = useState(false);

  // Reset viewport nudge when switching artworks so corrections don’t carry over.
  useEffect(() => {
    setNudge({ x: 0, y: 0 });
    setShown(false);
  }, [art.slug]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      e.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  // Track the rendered card size without forcing layout thrash on every map tick.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (!box) return;
      sizeRef.current = { w: box.width, h: box.height };
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        try {
          const { left, top } = computeCenteredAnchorPx(map, anchorVariant);
          const maxW = computePreviewMaxWidthPx(map, anchorVariant);
          const bounds =
            anchorVariant === "collection"
              ? getCollectionMapContentBounds()
              : getHomeVisibleMapBounds(map);
          const maxH = bounds
            ? Math.max(180, Math.round(bounds.bottom - bounds.top - 20))
            : PREVIEW_MAX_CAP;

          const { w, h } = sizeRef.current;
          if (w > 0 && h > 0) {
            let dx = 0;
            let dy = 0;

            if (bounds) {
              const pad = 12;
              let minCx = bounds.left + pad + w / 2;
              let maxCx = bounds.right - pad - w / 2;
              let minCy = bounds.top + pad + h / 2;
              let maxCy = bounds.bottom - pad - h / 2;
              if (minCx > maxCx) {
                minCx = maxCx = (bounds.left + bounds.right) / 2;
              }
              if (minCy > maxCy) {
                minCy = maxCy = (bounds.top + bounds.bottom) / 2;
              }
              const cx = Math.min(maxCx, Math.max(minCx, left));
              const cy = Math.min(maxCy, Math.max(minCy, top));
              dx = cx - left;
              dy = cy - top;
            }

            setNudge({ x: dx, y: dy });
            setShown(true);
          }

          setPos({ left, top, maxW, maxH });
        } catch {
          /* map mid-teardown */
        }
      });
    };

    tick();
    // `render` can fire continuously; use movement events to avoid choppy reflows.
    map.on("move", tick);
    map.on("moveend", tick);
    map.on("zoom", tick);
    map.on("zoomend", tick);
    map.on("rotate", tick);
    map.on("pitch", tick);
    map.on("resize", tick);
    window.addEventListener("scroll", tick, true);
    window.addEventListener("resize", tick);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      map.off("move", tick);
      map.off("moveend", tick);
      map.off("zoom", tick);
      map.off("zoomend", tick);
      map.off("rotate", tick);
      map.off("pitch", tick);
      map.off("resize", tick);
      window.removeEventListener("scroll", tick, true);
      window.removeEventListener("resize", tick);
    };
  }, [anchorVariant, map, popupOffsetY]);

  const primaryImage = art.image ?? art.images?.[0];

  // Provide arrow tip coordinates so the map can keep the selected dot directly underneath.
  useEffect(() => {
    if (!onArrowTipViewport) return;
    if (!shown) {
      onArrowTipViewport(null);
      return;
    }
    const arrow = arrowRef.current;
    if (!arrow) {
      onArrowTipViewport(null);
      return;
    }
    const r = arrow.getBoundingClientRect();
    // Arrow is a rotated square; use the bottom-middle of its bounding box as the tip point.
    onArrowTipViewport({ x: r.left + r.width / 2, y: r.bottom });
  }, [onArrowTipViewport, shown, pos.left, pos.top, nudge.x, nudge.y]);

  const { prevSlug, nextSlug } = useMemo(() => {
    if (artworks.length <= 1) return { prevSlug: null as string | null, nextSlug: null as string | null };
    const idx = Math.max(0, artworks.findIndex((a) => a.slug === art.slug));
    const prev = artworks[(idx - 1 + artworks.length) % artworks.length]?.slug ?? null;
    const next = artworks[(idx + 1) % artworks.length]?.slug ?? null;
    return { prevSlug: prev, nextSlug: next };
  }, [art.slug, artworks]);

  const detailHref = detailHrefForSlug(art.slug, homeQueryString);

  return (
    <div
      data-artwork-map-preview
      ref={rootRef}
      className="artwork-map-preview-root"
      style={
        {
          position: "fixed",
          left: pos.left,
          top: pos.top,
          maxWidth: `min(${pos.maxW}px, calc(100vw - 32px))`,
          width: "fit-content",
          minWidth: `min(${MIN_PREVIEW_PX}px, calc(100vw - 32px))`,
          maxHeight: pos.maxH,
          "--preview-max-h": `${pos.maxH}px`,
          display: "flex",
          flexDirection: "column",
          boxSizing: "border-box",
          zIndex: 60,
          pointerEvents: "auto",
          transform: `translate(calc(-50% + ${nudge.x}px), calc(-50% + ${nudge.y}px))`,
          willChange: "transform",
          opacity: shown ? 1 : 0,
          transition: "opacity 160ms ease",
        } as CSSProperties
      }
    >
      <div
        className={`artwork-map-preview-inner ${popupStyles.popupRoot}`}
        data-anchor-variant={anchorVariant}
      >
        <div className={popupStyles.topRow}>
          <div className={popupStyles.title}>{art.title}</div>
          <button
            type="button"
            className={popupStyles.closeBtn}
            aria-label="Close preview"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
          >
            ×
          </button>
        </div>

        <div className={popupStyles.meta}>
          {[art.artist?.trim(), art.year ? String(art.year) : undefined]
            .filter(Boolean)
            .join(", ") || art.category || "Artwork"}
        </div>

        <div className={popupStyles.imageBlock}>
          {primaryImage ? (
            <div className={popupStyles.imageFrame}>
              <img
                src={primaryImage}
                alt={art.title}
                loading="lazy"
                className={popupStyles.image}
              />
            </div>
          ) : (
            <div
              className={popupStyles.imagePlaceholder}
              role="img"
              aria-label="Photo not yet available"
            >
              <span className={popupStyles.placeholderInner} aria-hidden>
                Photo coming soon
              </span>
            </div>
          )}

          {prevSlug && nextSlug ? (
            <>
              <button
                type="button"
                className={`${popupStyles.artworkNavBtn} ${popupStyles.artworkNavBtnLeft}`}
                aria-label="Previous artwork"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectSlug(prevSlug);
                }}
              >
                ‹
              </button>
              <button
                type="button"
                className={`${popupStyles.artworkNavBtn} ${popupStyles.artworkNavBtnRight}`}
                aria-label="Next artwork"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectSlug(nextSlug);
                }}
              >
                ›
              </button>
            </>
          ) : null}
        </div>

        <div className={popupStyles.links}>
          <Link
            href={detailHref}
            className={popupStyles.link}
            prefetch={false}
            transitionTypes={["nav-forward"]}
            onClick={(e) => {
              if (
                e.metaKey ||
                e.ctrlKey ||
                e.shiftKey ||
                e.altKey ||
                e.button !== 0
              ) {
                return;
              }
              e.preventDefault();
              router.push(detailHref, { transitionTypes: ["nav-forward"] });
            }}
          >
            Details →
          </Link>
          {art.externalUrl ? (
            <a
              href={art.externalUrl}
              rel="noopener noreferrer"
              target="_blank"
              className={popupStyles.link}
              onClick={(e) => e.stopPropagation()}
            >
              Website →
            </a>
          ) : null}
        </div>
      </div>
      <div ref={arrowRef} className={popupStyles.previewArrow} aria-hidden />
    </div>
  );
}

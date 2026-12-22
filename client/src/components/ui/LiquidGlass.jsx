import { memo, useEffect, useId, useRef, useState } from "react";

import { useLightweightEffects } from '../../hooks/useLightweightEffects';

const MAX_CACHE_ENTRIES = 36;
const RESIZE_DEBOUNCE_MS = 100;
const BASE_RIM_WIDTH = 6;
const mapCache = new Map();

function getDevicePixelRatioCapped() {
  if (typeof window === "undefined") return 1;
  return Math.min(window.devicePixelRatio || 1, 2);
}

function clamp01(value) {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function buildMaps(w, h, r, bezel, dpr = 1) {
  const scale = Math.min(dpr || 1, 2);
  const cw = Math.max(4, Math.round(w * scale));
  const ch = Math.max(4, Math.round(h * scale));
  const cr = Math.min(r * scale, Math.min(cw, ch) / 2);
  const cbezel = Math.max(2, bezel * scale);
  const rimWidth = BASE_RIM_WIDTH * scale;

  const cacheKey = `${cw}x${ch}:${cr.toFixed(1)}:${cbezel.toFixed(1)}:${rimWidth.toFixed(1)}`;
  const cached = mapCache.get(cacheKey);
  if (cached) {
    mapCache.delete(cacheKey);
    mapCache.set(cacheKey, cached);
    return cached;
  }

  const dc = document.createElement("canvas");
  dc.width = cw;
  dc.height = ch;
  const dctx = dc.getContext("2d");
  dctx.fillStyle = "rgb(128,128,128)";
  dctx.fillRect(0, 0, cw, ch);
  const dImg = dctx.getImageData(0, 0, cw, ch);

  const sc = document.createElement("canvas");
  sc.width = cw;
  sc.height = ch;
  const sctx = sc.getContext("2d");
  const sImg = sctx.createImageData(cw, ch);

  const hw = cw / 2;
  const hh = ch / 2;

  // Signed distance to rounded rect (negative inside)
  const sdf = (x, y) => {
    const qx = Math.abs(x - hw) - (hw - cr);
    const qy = Math.abs(y - hh) - (hh - cr);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - cr;
  };
  const L = [-0.707, -0.707]; // light from top-left
  const edgeMargin = Math.ceil(cr + Math.max(cbezel, rimWidth)) + 2;
  const canSkipInterior = cw > edgeMargin * 2 && ch > edgeMargin * 2;

  for (let y = 0; y < ch; y++) {
    const inInnerBandY = canSkipInterior && y >= edgeMargin && y < ch - edgeMargin;
    for (let x = 0; x < cw; x++) {
      if (inInnerBandY && x === edgeMargin) {
        x = cw - edgeMargin - 1;
        continue;
      }

      const i = (y * cw + x) * 4;
      const dist = -sdf(x + 0.5, y + 0.5); // distance from edge, inward
      let R = 128;
      let G = 128;
      let A = 0;

      if (dist > -1 && (dist < cbezel || dist < rimWidth)) {
        const coverage = clamp01(dist + 0.5);
        // Outward normal from gradient of the SDF
        let nx = sdf(x + 1.5, y + 0.5) - sdf(x - 0.5, y + 0.5);
        let ny = sdf(x + 0.5, y + 1.5) - sdf(x + 0.5, y - 0.5);
        const len = Math.hypot(nx, ny) || 1;
        nx /= len;
        ny /= len;

        if (dist < cbezel) {
          const t = clamp01(dist / cbezel); // 0 at edge, 1 inward
          const mag = (1 - t) * (1 - t) * coverage; // strongest at the edge, anti-aliased
          R = 128 - nx * mag * 127; // sample inward = lens bend
          G = 128 - ny * mag * 127;
        }
        if (dist < rimWidth) {
          const d = nx * L[0] + ny * L[1];
          const dir = d > 0 ? d : -d * 0.4; // weaker counter-highlight
          const u = clamp01(dist / rimWidth);
          const rimFalloff = 4 * u * (1 - u); // quadratic falloff fading smoothly on both sides
          A = rimFalloff * coverage * dir * 255 * 0.9;
        }
      }

      dImg.data[i] = R;
      dImg.data[i + 1] = G;
      dImg.data[i + 2] = 128;
      dImg.data[i + 3] = 255;
      sImg.data[i] = 255;
      sImg.data[i + 1] = 255;
      sImg.data[i + 2] = 255;
      sImg.data[i + 3] = A;
    }
  }

  dctx.putImageData(dImg, 0, 0);
  sctx.putImageData(sImg, 0, 0);
  const result = { disp: dc.toDataURL(), spec: sc.toDataURL() };

  if (mapCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = mapCache.keys().next().value;
    mapCache.delete(oldestKey);
  }
  mapCache.set(cacheKey, result);
  return result;
}

const LiquidGlass = memo(function LiquidGlass({
  children,
  radius = 28,
  bezel = 26,
  strength = 48,
  blur = 0.8,
  className = "",
  style = {},
}) {
  const lightweight = useLightweightEffects();
  const ref = useRef(null);
  const id = "lg" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [dpr, setDpr] = useState(getDevicePixelRatioCapped);
  const [isNearViewport, setIsNearViewport] = useState(() => typeof IntersectionObserver === "undefined");
  const [maps, setMaps] = useState(null);

  useEffect(() => {
    if (lightweight) return;
    const el = ref.current;
    if (!el) return undefined;

    const measureNow = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      setSize((prev) =>
        Math.abs(w - prev.w) >= 1 || Math.abs(h - prev.h) >= 1 ? { w, h } : prev
      );
      setDpr(getDevicePixelRatioCapped());
    };

    // Measure immediately on mount, then debounce subsequent resizes/zoom (~100ms)
    measureNow();

    let debounceTimer = 0;
    const scheduleMeasure = () => {
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(measureNow, RESIZE_DEBOUNCE_MS);
    };

    const ro = new ResizeObserver(scheduleMeasure);
    ro.observe(el);
    window.addEventListener("resize", scheduleMeasure);

    let io;
    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(
        (entries) => {
          if (entries[0]) setIsNearViewport(entries[0].isIntersecting);
        },
        { rootMargin: "220px" }
      );
      io.observe(el);
    }

    return () => {
      if (debounceTimer) window.clearTimeout(debounceTimer);
      ro.disconnect();
      window.removeEventListener("resize", scheduleMeasure);
      if (io) io.disconnect();
    };
  }, [lightweight]);

  useEffect(() => {
    if (!lightweight && isNearViewport && size.w && size.h) {
      setMaps(buildMaps(size.w, size.h, radius, bezel, dpr));
    }
  }, [lightweight, isNearViewport, size.w, size.h, radius, bezel, dpr]);

  const effectiveBlur = Math.min(0.8, Math.max(0.5, blur));
  const bf = lightweight ? undefined : isNearViewport
    ? `url(#${id}) saturate(1.5) brightness(1.02)`
    : "blur(10px) saturate(1.5) brightness(1.02)";

  return (
    <div
      ref={ref}
      className={lightweight ? "mobile-glass " + className : className}
      style={{
        position: "relative",
        borderRadius: radius,
        background: lightweight ? undefined : "var(--lg-tint, rgba(255,255,255,0.08))",
        backdropFilter: bf,
        WebkitBackdropFilter: bf,
        boxShadow: lightweight ? undefined : "0 12px 32px rgba(0,0,0,.22)",
        ...style,
      }}
    >
      {!lightweight && isNearViewport && (
        <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden>
          <filter
            id={id}
            filterUnits="userSpaceOnUse"
            x="0"
            y="0"
            width={size.w}
            height={size.h}
            colorInterpolationFilters="sRGB"
          >
            {maps && (
              <feImage
                href={maps.disp}
                x="0"
                y="0"
                width={size.w}
                height={size.h}
                preserveAspectRatio="none"
                result="map"
              />
            )}
            <feDisplacementMap
              in="SourceGraphic"
              in2="map"
              scale={strength}
              xChannelSelector="R"
              yChannelSelector="G"
              result="d"
            />
            <feGaussianBlur in="d" stdDeviation={effectiveBlur} />
          </filter>
        </svg>
      )}
      {!lightweight && maps && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "inherit",
            backgroundImage: `url(${maps.spec})`,
            backgroundSize: "100% 100%",
            pointerEvents: "none",
          }}
        />
      )}
      <div
        style={{
          position: "relative",
          isolation: "isolate",
          ...(style?.height === "100%" ? { height: "100%" } : null),
        }}
      >
        {children}
      </div>
    </div>
  );
});

export default LiquidGlass;

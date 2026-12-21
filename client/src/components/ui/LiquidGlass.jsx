import { memo, useEffect, useId, useRef, useState } from "react";

const MAX_MAP_DIM = 360;
const MAX_CACHE_ENTRIES = 48;
const mapCache = new Map();

function buildMaps(w, h, r, bezel) {
  const scale = Math.min(1, MAX_MAP_DIM / Math.max(w, h));
  const cw = Math.max(4, Math.round(w * scale));
  const ch = Math.max(4, Math.round(h * scale));
  const cr = Math.min(r * scale, Math.min(cw, ch) / 2);
  const cbezel = Math.max(2, bezel * scale);

  const cacheKey = `${cw}x${ch}:${cr.toFixed(1)}:${cbezel.toFixed(1)}`;
  const cached = mapCache.get(cacheKey);
  if (cached) {
    mapCache.delete(cacheKey);
    mapCache.set(cacheKey, cached);
    return cached;
  }

  const mk = () => {
    const c = document.createElement("canvas");
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext("2d");
    return { c, ctx, img: ctx.createImageData(cw, ch) };
  };
  const D = mk();
  const S = mk();
  const hw = cw / 2;
  const hh = ch / 2;

  // signed distance to rounded rect (negative inside)
  const sdf = (x, y) => {
    const qx = Math.abs(x - hw) - (hw - cr);
    const qy = Math.abs(y - hh) - (hh - cr);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - cr;
  };
  const L = [-0.707, -0.707]; // light from top-left
  const rimWidth = Math.max(2.5, 6 * scale);

  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const i = (y * cw + x) * 4;
      const dist = -sdf(x + 0.5, y + 0.5); // distance from edge, inward
      let R = 128;
      let G = 128;
      let A = 0;
      if (dist >= 0 && (dist < cbezel || dist < rimWidth)) {
        // compute outward normal once when pixel falls in bezel or rim
        let nx = sdf(x + 1.5, y + 0.5) - sdf(x - 0.5, y + 0.5);
        let ny = sdf(x + 0.5, y + 1.5) - sdf(x + 0.5, y - 0.5);
        const len = Math.hypot(nx, ny) || 1;
        nx /= len;
        ny /= len;

        if (dist < cbezel) {
          const t = dist / cbezel; // 0 at edge, 1 inward
          const mag = (1 - t) * (1 - t); // strongest at the edge
          R = 128 - nx * mag * 127; // sample inward = lens bend
          G = 128 - ny * mag * 127;
        }
        if (dist < rimWidth) {
          const d = nx * L[0] + ny * L[1];
          const dir = d > 0 ? d : -d * 0.4; // weaker counter-highlight
          A = Math.pow(1 - dist / rimWidth, 1.5) * dir * 255 * 0.9;
        }
      }
      D.img.data[i] = R;
      D.img.data[i + 1] = G;
      D.img.data[i + 2] = 128;
      D.img.data[i + 3] = 255;
      S.img.data[i] = 255;
      S.img.data[i + 1] = 255;
      S.img.data[i + 2] = 255;
      S.img.data[i + 3] = A;
    }
  }
  D.ctx.putImageData(D.img, 0, 0);
  S.ctx.putImageData(S.img, 0, 0);
  const result = { disp: D.c.toDataURL(), spec: S.c.toDataURL() };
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
  const ref = useRef(null);
  const id = "lg" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [isNearViewport, setIsNearViewport] = useState(true);
  const [maps, setMaps] = useState(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;

    let rafId = 0;
    const ro = new ResizeObserver(() => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const w = el.offsetWidth;
        const h = el.offsetHeight;
        setSize((prev) =>
          Math.abs(w - prev.w) >= 4 || Math.abs(h - prev.h) >= 4 ? { w, h } : prev
        );
      });
    });
    ro.observe(el);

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
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      if (io) io.disconnect();
    };
  }, []);

  useEffect(() => {
    if (isNearViewport && size.w && size.h) {
      setMaps(buildMaps(size.w, size.h, radius, bezel));
    }
  }, [isNearViewport, size.w, size.h, radius, bezel]);

  const effectiveBlur = Math.min(blur, 0.45);
  const bf = isNearViewport
    ? `url(#${id}) saturate(1.5) brightness(1.02)`
    : "blur(10px) saturate(1.5) brightness(1.02)";

  return (
    <div
      ref={ref}
      className={className}
      style={{
        position: "relative",
        borderRadius: radius,
        background: "var(--lg-tint, rgba(255,255,255,0.08))",
        backdropFilter: bf,
        WebkitBackdropFilter: bf,
        boxShadow: "0 12px 32px rgba(0,0,0,.22)",
        ...style,
      }}
    >
      {isNearViewport && (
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
      {maps && (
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
      <div style={{ position: "relative", isolation: "isolate" }}>{children}</div>
    </div>
  );
});

export default LiquidGlass;

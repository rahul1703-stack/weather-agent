import { useEffect, useId, useRef, useState } from "react";

function buildMaps(w, h, r, bezel) {
  const mk = () => {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d");
    return { c, ctx, img: ctx.createImageData(w, h) };
  };
  const D = mk(), S = mk();
  const hw = w / 2, hh = h / 2;

  // signed distance to rounded rect (negative inside)
  const sdf = (x, y) => {
    const qx = Math.abs(x - hw) - (hw - r);
    const qy = Math.abs(y - hh) - (hh - r);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  };
  const L = [-0.707, -0.707]; // light from top-left

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const dist = -sdf(x + 0.5, y + 0.5); // distance from edge, inward
      let R = 128, G = 128, A = 0;
      if (dist >= 0 && dist < bezel) {
        // outward normal from gradient of the SDF
        let nx = sdf(x + 1.5, y + 0.5) - sdf(x - 0.5, y + 0.5);
        let ny = sdf(x + 0.5, y + 1.5) - sdf(x + 0.5, y - 0.5);
        const len = Math.hypot(nx, ny) || 1; nx /= len; ny /= len;
        const t = dist / bezel;                 // 0 at edge, 1 inward
        const mag = Math.pow(1 - t, 2);         // strongest at the edge
        R = 128 - nx * mag * 127;               // sample inward = lens bend
        G = 128 - ny * mag * 127;
      }
      if (dist >= 0 && dist < 6) {              // thin specular rim
        let nx = sdf(x + 1.5, y + 0.5) - sdf(x - 0.5, y + 0.5);
        let ny = sdf(x + 0.5, y + 1.5) - sdf(x + 0.5, y - 0.5);
        const len = Math.hypot(nx, ny) || 1; nx /= len; ny /= len;
        const d = nx * L[0] + ny * L[1];
        const dir = d > 0 ? d : -d * 0.4;       // weaker counter-highlight
        A = Math.pow(1 - dist / 6, 1.5) * dir * 255 * 0.9;
      }
      D.img.data.set([R, G, 128, 255], i);
      S.img.data.set([255, 255, 255, A], i);
    }
  }
  D.ctx.putImageData(D.img, 0, 0);
  S.ctx.putImageData(S.img, 0, 0);
  return { disp: D.c.toDataURL(), spec: S.c.toDataURL() };
}

export default function LiquidGlass({
  children, radius = 28, bezel = 26, strength = 48, blur = 0.8,
  className = "", style = {},
}) {
  const ref = useRef(null);
  const id = "lg" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [maps, setMaps] = useState(null);

  useEffect(() => {
    const el = ref.current;
    const ro = new ResizeObserver(() =>
      setSize({ w: el.offsetWidth, h: el.offsetHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (size.w && size.h) setMaps(buildMaps(size.w, size.h, radius, bezel));
  }, [size, radius, bezel]);

  const bf = `url(#${id}) saturate(1.6) brightness(1.05)`;
  return (
    <div
      ref={ref}
      className={className}
      style={{
        position: "relative",
        borderRadius: radius,
        background: "rgba(255,255,255,0.06)",
        backdropFilter: bf,
        WebkitBackdropFilter: bf,
        boxShadow: "0 12px 32px rgba(0,0,0,.25)",
        ...style,
      }}
    >
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden>
        <filter
          id={id}
          filterUnits="userSpaceOnUse"
          x="0" y="0" width={size.w} height={size.h}
          colorInterpolationFilters="sRGB"
        >
          {maps && (
            <feImage href={maps.disp} x="0" y="0" width={size.w} height={size.h}
                     preserveAspectRatio="none" result="map" />
          )}
          <feDisplacementMap in="SourceGraphic" in2="map" scale={strength}
                             xChannelSelector="R" yChannelSelector="G" result="d" />
          <feGaussianBlur in="d" stdDeviation={blur} />
        </filter>
      </svg>
      {maps && (
        <div style={{
          position: "absolute", inset: 0, borderRadius: "inherit",
          backgroundImage: `url(${maps.spec})`, backgroundSize: "100% 100%",
          pointerEvents: "none",
        }} />
      )}
      <div style={{ position: "relative" }}>{children}</div>
    </div>
  );
}

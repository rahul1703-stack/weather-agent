import { forwardRef, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { generateDisplacementMap } from '../../utils/liquidGlassMap';

/**
 * Detect Chromium-based browsers that support SVG `<filter>` inside `backdrop-filter`.
 * Safari and Firefox fall back to high-saturation CSS backdrop blur + specular rims.
 */
function supportsSvgBackdropFilter() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isChromium =
    /(?:Chrome|Chromium|CriOS|Edg|OPR|Brave)\//i.test(ua) &&
    !/(?:Firefox|FxiOS)\//i.test(ua);
  return isChromium && typeof CSS !== 'undefined' && CSS.supports('backdrop-filter', 'blur(2px)');
}

/**
 * LiquidGlass — Apple-style refractive liquid glass container.
 * Uses a dynamic rounded-rect SDF displacement map + optional 3-channel RGB chromatic
 * aberration in Chromium, falling back cleanly to saturated blur + specular rims elsewhere.
 */
const LiquidGlass = forwardRef(function LiquidGlass(
  {
    as: Component = 'div',
    radius = 16,
    blur = 2,
    refraction = 40,
    chromatic = true,
    tint,
    highlight = 135,
    interactive = true,
    enableFilter = true,
    className = '',
    style,
    onPointerMove,
    onPointerDown,
    onPointerUp,
    onPointerCancel,
    onPointerLeave,
    children,
    ...rest
  },
  forwardedRef
) {
  const uid = useId().replace(/:/g, '');
  const filterId = `liquid-glass-${uid}`;
  const localRef = useRef(null);

  const setRefs = useCallback(
    (node) => {
      localRef.current = node;
      if (typeof forwardedRef === 'function') forwardedRef(node);
      else if (forwardedRef) forwardedRef.current = node;
    },
    [forwardedRef]
  );

  const [inViewport, setInViewport] = useState(true);
  const [pressed, setPressed] = useState(false);
  const [size, setSize] = useState({ width: 360, height: 180 });
  const [exactSize, setExactSize] = useState({ width: 360, height: 180 });
  const [svgCapable] = useState(() => supportsSvgBackdropFilter());
  const [reducedTransparency, setReducedTransparency] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-transparency: reduce)').matches
  );
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  useEffect(() => {
    const mqTrans = window.matchMedia('(prefers-reduced-transparency: reduce)');
    const mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onTrans = () => setReducedTransparency(mqTrans.matches);
    const onMotion = () => setReducedMotion(mqMotion.matches);
    mqTrans.addEventListener('change', onTrans);
    mqMotion.addEventListener('change', onMotion);
    return () => {
      mqTrans.removeEventListener('change', onTrans);
      mqMotion.removeEventListener('change', onMotion);
    };
  }, []);

  // Gate SVG displacement filter to elements near/inside the viewport for performance
  useEffect(() => {
    const node = localRef.current;
    if (!node || !enableFilter || !svgCapable || typeof IntersectionObserver === 'undefined') return undefined;
    const obs = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setInViewport(entry.isIntersecting);
      },
      { rootMargin: '160px 0px' }
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, [enableFilter, svgCapable]);

  // Measure element dimensions (quantized for SDF cache; exact pixels for <feImage>)
  useEffect(() => {
    const node = localRef.current;
    if (!node || !enableFilter || !svgCapable || typeof ResizeObserver === 'undefined') return undefined;

    const updateSize = (w, h) => {
      if (w <= 0 || h <= 0) return;
      const ew = Math.max(48, Math.round(w));
      const eh = Math.max(48, Math.round(h));
      const qw = Math.max(48, Math.round(w / 16) * 16);
      const qh = Math.max(48, Math.round(h / 16) * 16);
      setExactSize((prev) => (prev.width === ew && prev.height === eh ? prev : { width: ew, height: eh }));
      setSize((prev) => (prev.width === qw && prev.height === qh ? prev : { width: qw, height: qh }));
    };

    const rect = node.getBoundingClientRect();
    updateSize(rect.width, rect.height);

    const ro = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (box) updateSize(box.width, box.height);
    });
    ro.observe(node);
    return () => ro.disconnect();
  }, [enableFilter, svgCapable]);

  const useSvgFilter = Boolean(enableFilter && svgCapable && !reducedTransparency && inViewport);

  const mapUrl = useMemo(() => {
    if (!useSvgFilter) return '';
    const scaleRatio = Math.min(1, 420 / Math.max(size.width, size.height));
    return generateDisplacementMap(
      size.width * scaleRatio,
      size.height * scaleRatio,
      radius * scaleRatio
    );
  }, [useSvgFilter, size.width, size.height, radius]);

  const handleMove = useCallback(
    (e) => {
      if (interactive && !reducedMotion && localRef.current) {
        const rect = localRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const mx = (((e.clientX - rect.left) / rect.width) * 100).toFixed(1);
          const my = (((e.clientY - rect.top) / rect.height) * 100).toFixed(1);
          localRef.current.style.setProperty('--mx', `${mx}%`);
          localRef.current.style.setProperty('--my', `${my}%`);
        }
      }
      onPointerMove?.(e);
    },
    [interactive, reducedMotion, onPointerMove]
  );

  const handleDown = useCallback(
    (e) => {
      if (interactive && !reducedMotion) setPressed(true);
      onPointerDown?.(e);
    },
    [interactive, reducedMotion, onPointerDown]
  );

  const handleUp = useCallback(
    (e) => {
      if (pressed) setPressed(false);
      onPointerUp?.(e);
    },
    [pressed, onPointerUp]
  );

  const handleCancel = useCallback(
    (e) => {
      if (pressed) setPressed(false);
      onPointerCancel?.(e);
    },
    [pressed, onPointerCancel]
  );

  const handleLeave = useCallback(
    (e) => {
      if (pressed) setPressed(false);
      onPointerLeave?.(e);
    },
    [pressed, onPointerLeave]
  );

  const activeScale = refraction + (pressed ? 14 : 0);
  const chromaSplit = typeof chromatic === 'number' ? chromatic : chromatic ? 4.5 : 0;

  const liquidMode = reducedTransparency
    ? 'reduced-transparency'
    : useSvgFilter && mapUrl
      ? 'svg'
      : 'fallback';

  const mergedStyle = {
    '--lg-radius': `${radius}px`,
    '--lg-blur': `${blur}px`,
    '--lg-angle': `${highlight}deg`,
    ...(tint ? { '--lg-tint': tint } : undefined),
    ...(liquidMode === 'svg'
      ? {
          backdropFilter: `url(#${filterId}) blur(${blur}px) saturate(165%) brightness(1.06)`,
          WebkitBackdropFilter: `url(#${filterId}) blur(${blur}px) saturate(165%) brightness(1.06)`,
        }
      : undefined),
    ...style,
  };

  return (
    <Component
      ref={setRefs}
      data-liquid-mode={liquidMode}
      data-liquid-pressed={pressed ? 'true' : undefined}
      className={`liquid-glass ${interactive ? 'is-interactive' : ''} ${className}`}
      style={mergedStyle}
      onPointerMove={handleMove}
      onPointerDown={handleDown}
      onPointerUp={handleUp}
      onPointerCancel={handleCancel}
      onPointerLeave={handleLeave}
      {...rest}
    >
      {liquidMode === 'svg' && (
        <svg
          width="0"
          height="0"
          aria-hidden="true"
          focusable="false"
          style={{ position: 'absolute', width: 0, height: 0, pointerEvents: 'none', overflow: 'hidden' }}
        >
          <defs>
            <filter
              id={filterId}
              x="0%"
              y="0%"
              width="100%"
              height="100%"
              filterUnits="objectBoundingBox"
              primitiveUnits="userSpaceOnUse"
              colorInterpolationFilters="sRGB"
            >
              <feImage
                href={mapUrl}
                x="0"
                y="0"
                width={exactSize.width}
                height={exactSize.height}
                preserveAspectRatio="none"
                result="dispMap"
              />
              {chromaSplit > 0 ? (
                <>
                  <feDisplacementMap
                    in="SourceGraphic"
                    in2="dispMap"
                    scale={activeScale + chromaSplit}
                    xChannelSelector="R"
                    yChannelSelector="G"
                    result="dispR"
                  />
                  <feColorMatrix
                    in="dispR"
                    type="matrix"
                    values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
                    result="redOnly"
                  />
                  <feDisplacementMap
                    in="SourceGraphic"
                    in2="dispMap"
                    scale={activeScale}
                    xChannelSelector="R"
                    yChannelSelector="G"
                    result="dispG"
                  />
                  <feColorMatrix
                    in="dispG"
                    type="matrix"
                    values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
                    result="greenOnly"
                  />
                  <feDisplacementMap
                    in="SourceGraphic"
                    in2="dispMap"
                    scale={Math.max(8, activeScale - chromaSplit)}
                    xChannelSelector="R"
                    yChannelSelector="G"
                    result="dispB"
                  />
                  <feColorMatrix
                    in="dispB"
                    type="matrix"
                    values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
                    result="blueOnly"
                  />
                  <feBlend in="redOnly" in2="greenOnly" mode="screen" result="rg" />
                  <feBlend in="rg" in2="blueOnly" mode="screen" result="rgb" />
                </>
              ) : (
                <feDisplacementMap
                  in="SourceGraphic"
                  in2="dispMap"
                  scale={activeScale}
                  xChannelSelector="R"
                  yChannelSelector="G"
                />
              )}
            </filter>
          </defs>
        </svg>
      )}
      {children}
    </Component>
  );
});

export default LiquidGlass;

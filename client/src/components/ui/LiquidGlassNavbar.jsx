import useAppStore from '../../stores/appStore';
/**
 * Nimbus UI · Liquid Navbar — "Waterline"
 * Performance-tuned for mobile GPUs: early SDF discard, droplet-scoped caustics,
 * capped 1.5x backing DPR, rAF-coalesced resize measurement, and zero-GC physics step.
 * by guglielmogiannattasio.it · SkyGuard adaptation.
 */

import { memo, useCallback, useId, useLayoutEffect, useRef, useState } from 'react';

import { useLightweightEffects } from '../../hooks/useLightweightEffects';

const PAD = 14; // canvas bleed around the pill, for shadows and ripples

const VERT = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
const FRAG = `precision mediump float;
uniform vec2 uRes;uniform float uDpr;uniform float uTime;uniform vec4 uPill;
uniform vec4 uBlob[5];uniform float uSy[5];uniform vec4 uRip[6];uniform vec3 uMouse;uniform float uDark;uniform float uAmb;
float sdRB(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float sdCap(vec2 p,vec4 B,float sy){p-=B.xy;p.y/=sy;p.x=max(abs(p.x)-B.z,0.);return(length(p)-B.w)*min(1.,sy);}
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float dropD(vec2 p){
  float d=1e4;
  for(int i=0;i<5;i++){
    if(uBlob[i].w<=.5)break;
    d=smin(d,sdCap(p,uBlob[i],uSy[i]),13.);
  }
  return d;
}
float pillD(vec2 p){vec2 h=uPill.zw*.5;return sdRB(p-uPill.xy-h,h,h.y);}
float lens(float d,float w){float t=clamp(-d/w,0.,1.);return sqrt(1.-(1.-t)*(1.-t));}
float waves(vec2 p){
  float w=0.;
  for(int i=0;i<6;i++){
    vec4 R=uRip[i];
    if(R.w>0.){float x=length(p-R.xy)-R.z*240.;w+=R.w*exp(-R.z*1.7)*sin(x*.3)*exp(-x*x/700.);}
  }
  if(uMouse.z>.001){vec2 m=p-uMouse.xy;w+=uMouse.z*3.6*exp(-dot(m,m)/1000.);}
  w+=uAmb*(sin(p.x*.05+uTime*1.2)*.45+sin(p.x*.13-uTime*.85+p.y*.2)*.25);
  return w;
}
float H(vec2 p){float dp=pillD(p);return lens(dp,uPill.w*.36)*2.4+lens(dropD(p),11.)*7.5+waves(p)*smoothstep(0.,7.,-dp);}
float caus(vec2 p,float t){
  vec2 q=p;float c=0.;
  for(int i=0;i<2;i++){q+=vec2(sin(q.y*1.1+t),cos(q.x*1.3-t*.7))*.6;c+=1./(1.+16.*abs(sin(q.x)*sin(q.y)));}
  return c*.5;
}
void main(){
  vec2 p=vec2(gl_FragCoord.x,uRes.y*uDpr-gl_FragCoord.y)/uDpr;
  float dp=pillD(p);
  if(dp>2.){gl_FragColor=vec4(0.);return;}
  float dd=dropD(p);
  float h0=H(p);
  vec3 n=normalize(vec3(h0-H(p+vec2(1.,0.)),h0-H(p+vec2(0.,1.)),1.));
  vec3 V=vec3(0.,0.,1.);
  float spec=pow(max(dot(reflect(-normalize(vec3(-.45,-.8,.85)),n),V),0.),70.);
  float spec2=pow(max(dot(reflect(-normalize(vec3(.6,.75,.7)),n),V),0.),22.)*.3;
  float fres=clamp((1.-n.z)*4.,0.,1.);
  vec3 irid=.5+.5*cos(6.2831*(vec3(0.,.33,.67)+fres*.85+p.x*.0028+uTime*.035));
  float pm=(1.-smoothstep(-1.,1.,dp));
  float dm=(1.-smoothstep(-1.,1.,dd))*(1.-smoothstep(-2.,1.,dp));
  float sh=(1.-smoothstep(-9.,9.,dropD(p-vec2(0.,5.))))*(1.-dm)*pm*(.11+.07*uDark);
  vec3 c=vec3(0.,.14,.36)*sh;float a=sh;
  float pa=clamp(pm*(fres*.5+spec*.9+spec2),0.,1.);
  c=mix(vec3(1.),irid,.5*fres)*pa+c*(1.-pa);a=pa+a*(1.-pa);
  if(dm>.001){
    float th=lens(dd,11.);
    float cs=caus((p+n.xy*th*18.)*.085,uTime*.9);
    vec3 tint=mix(vec3(.80,.95,1.),vec3(.55,.82,1.),uDark);
    float rim=dm*(1.-smoothstep(0.,8.,-dd));
    float cres=dm*smoothstep(.12,.55,dot(n.xy,normalize(vec2(.55,.85))))*smoothstep(0.,3.,-dd);
    float body=.5+.5*clamp(-n.y*3.,-1.,1.);
    float da=dm*(.26+.14*body)*(1.-.35*uDark);vec3 dc=mix(tint,vec3(1.),body*.6);
    float la=rim*.22;vec3 lc=mix(vec3(0.,.42,.78),vec3(.1,.55,.95),uDark);dc=lc*la+dc*da*(1.-la);da=la+da*(1.-la);
    la=clamp(cres*.7+smoothstep(.6,1.,cs)*.28*th*dm,0.,1.);dc=vec3(1.)*la+dc*(1.-la);da=la+da*(1.-la);
    la=clamp(dm*(spec*1.2+spec2*.5),0.,1.);dc=vec3(1.)*la+dc*(1.-la);da=la+da*(1.-la);
    la=dm*smoothstep(-2.,0.,dd)*.4;dc=mix(vec3(1.),irid,.35)*la+dc*(1.-la);da=la+da*(1.-la);
    c=dc+c*(1.-da);a=da+a*(1.-da);
  }
  gl_FragColor=vec4(c,a);
}`;

function makeState() {
  return {
    a: { x: 0, v: 0 },
    b: { x: 0, v: 0 },
    sy: { s: 1, v: 0 },
    lead: 0,
    lagFrom: 0,
    sats: [],
    rips: [],
    t: { x: 0, cy: 0, q: 0, r: 21 },
    q: 0,
    mouse: { x: 0, y: 0, s: 0, on: false },
    moving: false,
    split: false,
    ready: false,
    w: 0,
    h: 0,
    dpr: 1,
    visible: true,
    reduce: false,
    raf: 0,
    last: 0,
    time: 0,
    blobs: new Float32Array(20),
    scales: new Float32Array(5).fill(1),
    ripples: new Float32Array(24),
    glc: null,
  };
}

function initGL(canvas) {
  const gl = canvas.getContext('webgl', {
    premultipliedAlpha: true,
    alpha: true,
    antialias: false,
    powerPreference: 'low-power',
    depth: false,
    stencil: false,
  });
  if (!gl) return null;
  const sh = (type, src) => {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  };
  const vs = sh(gl.VERTEX_SHADER, VERT);
  const fs = sh(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;
  const p = gl.createProgram();
  if (!p) return null;
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
  gl.useProgram(p);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(p, 'a');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = {};
  for (const n of ['uRes', 'uDpr', 'uTime', 'uPill', 'uBlob', 'uSy', 'uRip', 'uMouse', 'uDark', 'uAmb']) {
    u[n] = gl.getUniformLocation(p, n);
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return {
    gl,
    u,
    dispose: () => {
      gl.deleteBuffer(buf);
      gl.deleteProgram(p);
    },
  };
}

function supportsRefraction() {
  if (typeof window === 'undefined' || typeof CSS === 'undefined') return false;
  const ua = navigator.userAgent;
  return (
    /Chrome\/|Chromium\/|Edg\//.test(ua) &&
    !/Firefox\//.test(ua) &&
    Boolean(CSS.supports?.('backdrop-filter', 'url(#a)'))
  );
}

const LiquidGlassNavbar = memo(function LiquidGlassNavbar({
  items,
  defaultActive = 0,
  active,
  onChange,
  tone = 'light',
  compact,
  sound = false,
  className,
  style,
}) {
  const lightweight = useLightweightEffects();
  const reduce = useAppStore(s => s.preferences.reduced || s.preferences.battery);
  const [inner, setInner] = useState(defaultActive);
  const current = Math.max(0, Math.min(items.length - 1, active ?? inner));
  const navRef = useRef(null);
  const canvasRef = useRef(null);
  const dropRef = useRef(null);
  const itemRefs = useRef([]);
  const audio = useRef(null);
  const st = useRef(makeState());
  const [gl, setGl] = useState('off');
  const [refract, setRefract] = useState(false);
  const filterId = 'nimbus-' + useId().replace(/[^a-z0-9_-]/gi, '');
  const wake = useRef(() => {});
  const activeRef = useRef(current);
  const [fx, setFx] = useState({ i: -1, n: 0 });
  const dark = tone === 'dark' ? 1 : 0;
  const darkRef = useRef(dark);
  darkRef.current = dark;

  const draw = useCallback(() => {
    const s = st.current;
    const T = s.t;
    const sep = Math.abs(s.a.x - s.b.x);
    const thin = Math.min(sep / (2 * (s.q + T.r) || 1), 1);
    const r = T.r * (1 - 0.3 * thin);
    if (s.glc) {
      const { gl: g, u } = s.glc;
      g.viewport(0, 0, g.drawingBufferWidth, g.drawingBufferHeight);
      g.uniform2f(u.uRes, s.w + PAD * 2, s.h + PAD * 2);
      g.uniform1f(u.uDpr, s.dpr);
      g.uniform1f(u.uTime, s.time);
      g.uniform4f(u.uPill, PAD, PAD, s.w, s.h);
      const { blobs, scales: sy, ripples: rips } = s;
      blobs.fill(0);
      rips.fill(0);
      const head = s.lead === 0 ? s.a : s.b;
      const tail = s.lead === 0 ? s.b : s.a;
      blobs.set(
        [
          head.x,
          T.cy,
          s.q * (1 - 0.25 * thin),
          T.r * (1 - 0.12 * thin),
          tail.x,
          T.cy,
          s.q * (1 - 0.8 * thin),
          T.r * (1 - 0.5 * thin),
        ],
        0
      );
      sy[0] = sy[1] = s.sy.s;
      const satCount = Math.min(3, s.sats.length);
      for (let i = 0; i < satCount; i++) {
        const d = s.sats[i];
        blobs.set([d.x, d.y, 0, d.r], 8 + i * 4);
      }
      g.uniform4fv(u.uBlob, blobs);
      g.uniform1fv(u.uSy, sy);
      const ripStart = Math.max(0, s.rips.length - 6);
      for (let i = ripStart; i < s.rips.length; i++) {
        const p = s.rips[i];
        rips.set([p.x, p.y, p.age, p.amp], (i - ripStart) * 4);
      }
      g.uniform4fv(u.uRip, rips);
      g.uniform3f(u.uMouse, s.mouse.x, s.mouse.y, s.mouse.s);
      g.uniform1f(u.uDark, darkRef.current);
      g.uniform1f(u.uAmb, s.reduce ? 0 : 1);
      g.clearColor(0, 0, 0, 0);
      g.clear(g.COLOR_BUFFER_BIT);
      g.drawArrays(g.TRIANGLES, 0, 3);
    } else if (dropRef.current) {
      const left = Math.min(s.a.x, s.b.x) - s.q - r - PAD;
      const width = sep + 2 * (s.q + r);
      dropRef.current.style.width = `${width}px`;
      dropRef.current.style.transform = `translateX(${left}px) scaleY(${s.sy.s})`;
    }
  }, []);

  const step = useCallback((dt, now) => {
    const s = st.current;
    const T = s.t;
    s.time += dt;
    s.q += (T.q - s.q) * Math.min(1, dt * 12);
    let still = Math.abs(s.q - T.q) < 0.05;

    if (s.reduce) {
      s.a.x = s.b.x = T.x;
      s.a.v = s.b.v = 0;
      s.q = T.q;
      s.sy.s = 1;
      s.sy.v = 0;
      s.sats.length = 0;
      s.rips.length = 0;
      s.split = false;
    } else {
      const lo = PAD + 6 + s.q + T.r - 3;
      const hi = PAD + s.w - 6 - s.q - T.r + 3;
      for (let i = 0; i < 2; i++) {
        const B = i === 0 ? s.a : s.b;
        const lead = i === s.lead;
        const k = lead ? 210 : 72;
        const c = lead ? 25 : 13;
        const f = !lead && now < s.lagFrom ? 0.08 : 1;
        B.v += (k * (T.x - B.x) - c * B.v) * dt * f;
        B.x += B.v * dt;
        if (B.x < lo || B.x > hi) {
          s.sy.v -= Math.min(Math.abs(B.v), 900) * 0.0016;
          B.x = Math.max(lo, Math.min(hi, B.x));
          B.v *= -0.25;
        }
        if (Math.abs(T.x - B.x) > 0.3 || Math.abs(B.v) > 3) still = false;
      }

      const L = s.lead === 0 ? s.a : s.b;
      const syT = 1 - 0.2 * Math.min(Math.abs(L.v) / 1500, 1);
      s.sy.v += (280 * (syT - s.sy.s) - 9 * s.sy.v) * dt;
      s.sy.s += s.sy.v * dt;
      if (Math.abs(s.sy.s - 1) > 0.002 || Math.abs(s.sy.v) > 0.02) still = false;

      const sep = Math.abs(s.a.x - s.b.x);
      const r = T.r * (1 - 0.3 * Math.min(sep / (2 * (s.q + T.r) || 1), 1));
      if (!s.split && s.moving && sep - 2 * T.q - 2 * r > -6) {
        s.split = true;
        const bLo = s.lead === 0 ? s.b : s.a;
        const bHi = s.lead === 0 ? s.a : s.b;
        const ts = [0.3, 0.5, 0.72];
        for (let j = 0; j < 3; j++) {
          s.sats.push({
            x: bLo.x + (bHi.x - bLo.x) * ts[j] + (Math.random() - 0.5) * 6,
            y: T.cy + (Math.random() - 0.5) * 10,
            vx: (bLo.v + bHi.v) * 0.45,
            vy: (Math.random() - 0.5) * 60,
            r: 5 + Math.random() * 3 - j * 0.5,
            k: 70 + Math.random() * 90,
          });
        }
      }

      // In-place compaction for satellite droplets (avoids per-frame allocation)
      let satWrite = 0;
      const minX = PAD + 8;
      const maxX = PAD + s.w - 8;
      for (let i = 0; i < s.sats.length; i++) {
        const d = s.sats[i];
        d.vx += (d.k * (T.x - d.x) - 9 * d.vx) * dt;
        d.vy += (90 * (T.cy - d.y) - 7 * d.vy) * dt;
        d.x = Math.max(minX + d.r, Math.min(maxX - d.r, d.x + d.vx * dt));
        d.y = Math.max(T.cy - T.r + d.r, Math.min(T.cy + T.r - d.r, d.y + d.vy * dt));
        if (Math.abs(T.x - d.x) < T.q + T.r * 0.5) d.r -= dt * 26;
        if (d.r > 0.6) s.sats[satWrite++] = d;
      }
      s.sats.length = satWrite;
      if (satWrite > 0) still = false;
    }

    if (s.moving && still) {
      s.moving = false;
      if (!s.reduce) s.rips.push({ x: T.x, y: T.cy, age: 0, amp: s.split ? 1.2 : 0.7 });
    }

    // In-place compaction for ripples
    let ripWrite = 0;
    for (let i = 0; i < s.rips.length; i++) {
      const rp = s.rips[i];
      rp.age += dt;
      if (rp.age < 1.25) s.rips[ripWrite++] = rp;
    }
    s.rips.length = ripWrite;

    const hover = s.mouse.on && !s.reduce ? 1 : 0;
    s.mouse.s += (hover - s.mouse.s) * Math.min(1, dt * 16);
    if (Math.abs(hover - s.mouse.s) < 0.005 || s.reduce) s.mouse.s = hover;
    return !s.reduce && (!still || ripWrite > 0 || s.mouse.s !== hover);
  }, []);

  const measure = useCallback(
    (animate) => {
      const nav = navRef.current;
      const item = itemRefs.current[activeRef.current];
      if (!nav || !item) return;
      const s = st.current;
      const area = nav.getBoundingClientRect();
      const target = item.getBoundingClientRect();
      if (!area.width || !target.width) return;
      const r = Math.min(target.height, target.width) / 2;
      const x = PAD + target.left - area.left + target.width / 2;
      const cy = PAD + target.top - area.top + target.height / 2;
      const distance = Math.abs(x - s.t.x);
      s.w = area.width;
      s.h = area.height;
      s.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      s.t = { x, cy, r, q: target.width / 2 - r };

      const canvas = canvasRef.current;
      if (canvas) {
        const w = s.w + PAD * 2;
        const h = s.h + PAD * 2;
        const pw = Math.round(w * s.dpr);
        const ph = Math.round(h * s.dpr);
        if (canvas.width !== pw) canvas.width = pw;
        if (canvas.height !== ph) canvas.height = ph;
        const cssW = `${w}px`;
        const cssH = `${h}px`;
        if (canvas.style.width !== cssW) canvas.style.width = cssW;
        if (canvas.style.height !== cssH) canvas.style.height = cssH;
      }

      if (animate && s.ready && !s.reduce && distance > 0.5) {
        s.lead = x > s.a.x ? 0 : 1;
        s.lagFrom = performance.now() + Math.min(125, distance * 0.45);
        s.moving = true;
        s.split = false;
        s.sats.length = 0;
      } else if (!s.ready || !animate || s.reduce) {
        s.a.x = s.b.x = x;
        s.a.v = s.b.v = s.sy.v = 0;
        s.sy.s = 1;
        s.q = s.t.q;
        s.moving = s.split = false;
        s.sats.length = 0;
        s.rips.length = 0;
        s.ready = true;
      }

      if (s.visible) {
        draw();
        wake.current();
      }
    },
    [draw]
  );

  useLayoutEffect(() => {
    const nav = navRef.current;
    const canvas = canvasRef.current;
    if (!nav || !canvas) return undefined;
    const s = st.current;
    // The fixed mobile bar uses the existing CSS pill instead of a WebGL surface.
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    let inView = true;
    let measureRaf = 0;

    function stop() {
      cancelAnimationFrame(s.raf);
      s.raf = s.last = 0;
    }
    function frame(now) {
      s.raf = 0;
      if (!s.visible || !s.ready) return;
      const elapsed = s.last ? Math.min(0.15, Math.max(0, (now - s.last) / 1000)) : 1 / 60;
      const steps = Math.max(1, Math.ceil(elapsed * 60));
      const dt = elapsed / steps;
      let moving = false;
      for (let i = 0; i < steps; i++) {
        moving = step(dt, now - (steps - i - 1) * dt * 1000);
      }
      draw();
      s.last = moving ? now : 0;
      if (moving) wake.current();
    }
    wake.current = () => {
      if (!s.raf && s.visible && s.ready) s.raf = requestAnimationFrame(frame);
    };
    function visibility() {
      s.visible = inView && !document.hidden;
      if (s.visible) wake.current();
      else stop();
    }
    function init() {
      try {
        s.glc = lightweight ? null : initGL(canvas);
      } catch {
        s.glc = null;
      }
      setGl(s.glc ? 'on' : 'off');
      measure(false);
    }
    function lost(e) {
      e.preventDefault();
      s.glc = null;
      setGl('off');
      draw();
    }
    function preference() {
      s.reduce = media.matches || reduce;
      setRefract(!lightweight && !s.reduce && supportsRefraction());
      measure(false);
    }
    function scheduleMeasure() {
      if (measureRaf) return;
      measureRaf = requestAnimationFrame(() => {
        measureRaf = 0;
        measure(false);
      });
    }

    s.reduce = media.matches || reduce;
    init();
    preference();
    const resize = new ResizeObserver(scheduleMeasure);
    resize.observe(nav);
    const view = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      visibility();
    });
    view.observe(nav);
    document.addEventListener('visibilitychange', visibility);
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', init);
    media.addEventListener('change', preference);

    return () => {
      stop();
      if (measureRaf) cancelAnimationFrame(measureRaf);
      wake.current = () => {};
      resize.disconnect();
      view.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', init);
      media.removeEventListener('change', preference);
      s.glc?.dispose();
      s.glc = null;
      s.ready = false;
      void audio.current?.close();
      audio.current = null;
    };
  }, [draw, measure, step, items.length, lightweight, reduce]);

  useLayoutEffect(() => {
    activeRef.current = current;
    measure(true);
  }, [current, measure, tone, compact]);

  function point(e) {
    const area = e.currentTarget.getBoundingClientRect();
    return { x: PAD + e.clientX - area.left, y: PAD + e.clientY - area.top };
  }

  function choose(i, item) {
    const s = st.current;
    if (!s.reduce) {
      const el = itemRefs.current[i];
      if (el) {
        s.rips.push({ x: PAD + el.offsetLeft + el.offsetWidth / 2, y: s.t.cy, age: 0, amp: 1.5 });
      }
      s.sy.v = -2.1;
      wake.current();
      setFx((prev) => ({ i, n: prev.n + 1 }));
    }
    if (sound && typeof AudioContext !== 'undefined') {
      const ac = (audio.current ??= new AudioContext());
      void ac.resume();
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      const time = ac.currentTime;
      osc.frequency.setValueAtTime(440, time);
      osc.frequency.exponentialRampToValueAtTime(910, time + 0.09);
      gain.gain.setValueAtTime(0.04, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);
      osc.connect(gain).connect(ac.destination);
      osc.start(time);
      osc.stop(time + 0.12);
    }
    if (active === undefined) setInner(i);
    onChange?.(i, item);
  }

  return (
    <nav
      ref={navRef}
      aria-label="Mobile navigation"
      className={['nimbus-nav', className].filter(Boolean).join(' ')}
      data-tone={tone}
      data-gl={gl}
      data-compact={compact}
      data-refract={refract ? 'on' : 'off'}
      style={{ '--n-filter': `url(#${filterId})`, ...style }}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse' || st.current.reduce) return;
        Object.assign(st.current.mouse, point(e), { on: true });
        wake.current();
      }}
      onPointerLeave={() => {
        if (st.current.mouse.on) {
          st.current.mouse.on = false;
          wake.current();
        }
      }}
    >
      {refract && (
        <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
          <defs>
            <filter id={filterId} x="-10%" y="-25%" width="120%" height="150%">
              <feTurbulence type="fractalNoise" baseFrequency=".014 .03" numOctaves="1" result="water" />
              <feDisplacementMap in="SourceGraphic" in2="water" scale="12" xChannelSelector="R" yChannelSelector="G" />
            </filter>
          </defs>
        </svg>
      )}
      <span className="nimbus-glass" aria-hidden="true" />
      <canvas className="nimbus-water" ref={canvasRef} aria-hidden="true" />
      <span className="nimbus-drop" ref={dropRef} aria-hidden="true" />
      {items.map((item, i) => {
        const content = (
          <>
            <span className="nv-ico" key={fx.i === i ? fx.n : 0} data-fx={fx.i === i && current === i ? item.fx : undefined}>
              {item.icon}
            </span>
            <span className="nimbus-label">{item.label}</span>
          </>
        );
        const props = {
          className: 'nimbus-item',
          'data-tab': item.label,
          'aria-current': current === i ? 'page' : undefined,
          onClick: () => choose(i, item),
          ref: (el) => {
            itemRefs.current[i] = el;
          },
        };
        return item.href ? (
          <a {...props} key={item.label} href={item.href}>
            {content}
          </a>
        ) : (
          <button {...props} key={item.label} type="button">
            {content}
          </button>
        );
      })}
    </nav>
  );
});

export default LiquidGlassNavbar;

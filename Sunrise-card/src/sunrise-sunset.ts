import { sampleTimes, skyState, travel, type SkyTimes } from "./sky.js";
import { template } from "./template.js";

export type { SkyTimes, Time } from "./sky.js";

const lerp = (from: number, to: number, t: number) => from + (to - from) * t;

function draw(path: SVGPathElement, fraction: number) {
  // A zero-length dash with round caps would otherwise leave a visible dot.
  path.style.opacity = fraction === 0 ? "0" : "1";
  path.style.strokeDashoffset = String(1 - fraction);
}

function marker(path: SVGPathElement, icon: SVGGElement) {
  // Detached, immutable geometry keeps measurements independent of animated styles.
  const curve = path.cloneNode() as SVGPathElement;
  const length = curve.getTotalLength();
  return (progress: number, opacity: number) => {
    const { x, y } = curve.getPointAtLength(length * progress);
    icon.setAttribute("transform", `translate(${x} ${y})`);
    icon.style.opacity = String(opacity);
  };
}

function target(state: ReturnType<typeof skyState>) {
  return {
    sun: state.sun.progress, moon: state.moon.progress,
    sunAlpha: state.sun.up ? 1 : state.sun.progress === 1 ? 0.35 : 0,
    moonAlpha: state.moon.up ? 1 : 0
  };
}

export class SunriseSunset extends HTMLElement {
  private root = this.attachShadow({ mode: "open" });
  private card: HTMLElement;
  private solar: SVGPathElement;
  private lunar: SVGPathElement;
  private trail: SVGPathElement;
  private sun: SVGGElement;
  private moveSun: ReturnType<typeof marker>;
  private moveMoon: ReturnType<typeof marker>;
  private reduced = matchMedia("(prefers-reduced-motion: reduce)");
  private observer?: IntersectionObserver;
  private timer?: number;
  private frame = 0;
  private started = false;
  private times: SkyTimes = sampleTimes;
  private position = { sun: 0, moon: 0, sunAlpha: 0, moonAlpha: 0 };

  constructor() {
    super();
    this.root.append(template.content.cloneNode(true));
    this.card = this.root.querySelector("section")!;
    this.solar = this.root.querySelector("#solar")!;
    this.lunar = this.root.querySelector("#lunar")!;
    this.trail = this.root.querySelector("#trail")!;
    this.sun = this.root.querySelector("#sun")!;
    this.moveSun = marker(this.solar, this.sun);
    this.moveMoon = marker(this.lunar, this.root.querySelector("#moon")!);
  }

  set props(value: SkyTimes) {
    this.times = { ...value };
    if (this.isConnected) this.update();
  }

  get props(): SkyTimes { return { ...this.times }; }

  connectedCallback() {
    this.reduced.addEventListener("change", this.refresh);
    document.addEventListener("visibilitychange", this.refresh);
    this.update();
    if (!this.started) {
      if (typeof IntersectionObserver === "undefined") this.start();
      else {
        this.observer = new IntersectionObserver(entries => {
          if (entries.some(entry => entry.isIntersecting)) this.start();
        });
        this.observer.observe(this);
      }
    }
  }

  disconnectedCallback() {
    this.observer?.disconnect();
    this.reduced.removeEventListener("change", this.refresh);
    document.removeEventListener("visibilitychange", this.refresh);
    clearTimeout(this.timer);
    cancelAnimationFrame(this.frame);
  }

  private start() {
    if (!this.isConnected || this.started) return;
    this.observer?.disconnect();
    this.started = true;
    this.card.classList.add("ready");
    if (!this.reduced.matches) this.card.classList.add("enter");
    this.update(true);
  }

  /** Replay the entrance, e.g. from the standalone test clock. */
  replay() {
    this.started = false;
    this.card.classList.remove("enter");
    this.position = { sun: 0, moon: 0, sunAlpha: 0, moonAlpha: 0 };
    this.start();
  }

  private refresh = () => this.update();

  private update(entrance = false) {
    clearTimeout(this.timer);
    const state = skyState(this.times);
    const [rise, set, moonrise, moonset] = state.labels;
    this.root.querySelector("svg")!.setAttribute("aria-label",
      `Sun is ${state.sun.up ? "up" : "down"}. Sunrise ${rise}, sunset ${set}. ` +
      `Moon is ${state.moon.up ? "up" : "down"}. Moon rises ${moonrise}, sets ${moonset}.`);
    this.root.querySelectorAll("time").forEach((el, i) => {
      if (el.textContent !== state.labels[i]) el.textContent = state.labels[i];
    });
    for (const key of ["dawn", "dusk", "night"] as const) {
      this.root.querySelector<HTMLElement>("." + key)!.style.opacity = String(state[key]);
    }
    this.lunar.style.stroke = `color-mix(in srgb, #2f4f85, #aac4eb ${state.night * 100}%)`;
    if (this.times.now === undefined && !document.hidden) {
      this.timer = window.setTimeout(this.refresh, 60000 - Date.now() % 60000);
    }
    if (!this.started && this.reduced.matches) return this.start();
    if (!this.started) return;
    this.animateSky(target(state), entrance);
  }

  private animateSky(to: ReturnType<typeof target>, entrance: boolean) {
    cancelAnimationFrame(this.frame);
    const from = this.position;
    const start = performance.now();
    const delay = entrance ? 1200 : 0;
    const duration = entrance ? 2000 : 650;

    const tick = (timestamp: number) => {
      const elapsed = this.reduced.matches ? delay + duration : Math.max(0, timestamp - start);
      const arcs = elapsed < delay ? 1 - (1 - elapsed / delay) ** 3 : 1;
      const t = travel((elapsed - delay) / duration);
      const p = this.position = {
        sun: lerp(from.sun, to.sun, t), moon: lerp(from.moon, to.moon, t),
        sunAlpha: lerp(from.sunAlpha, to.sunAlpha, Math.min(1, t * 3)),
        moonAlpha: lerp(from.moonAlpha, to.moonAlpha, Math.min(1, t * 2))
      };
      draw(this.solar, arcs);
      draw(this.lunar, arcs);
      draw(this.trail, p.sun);
      this.moveSun(p.sun, p.sunAlpha);
      this.moveMoon(p.moon, p.moonAlpha);
      const light = Math.sin(Math.PI * p.sun);
      this.sun.style.color = `rgb(${255 - 8 * light} ${136 + 61 * light} ${30 + 13 * light})`;
      if (elapsed < delay + duration) this.frame = requestAnimationFrame(tick);
    };
    tick(start);
  }
}

if (!customElements.get("sunrise-sunset")) customElements.define("sunrise-sunset", SunriseSunset);

declare global {
  interface HTMLElementTagNameMap {
    "sunrise-sunset": SunriseSunset;
  }
}

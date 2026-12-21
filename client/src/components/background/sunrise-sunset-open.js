import { conditions, normalizeWeather } from "./conditions.js";
import { moonFace, sampleTimes, skyState } from "./sky.js";
import { createAtmosphere } from "./weather.js";
const backgroundTemplate = document.createElement("template");
backgroundTemplate.innerHTML = `
<style>
  :host {
    display: block; position: fixed; inset: 0; overflow: hidden; pointer-events: none;
    background: linear-gradient(#427bc5, #85b5eb 55%, #d9eaff 86%);
  }
  .starfield { transition: opacity .65s; }
  .stars, .stars::after {
    position: absolute; display: block; width: 2px; height: 2px; background: white; border-radius: 50%;
  }
  .stars { box-shadow: var(--points); animation: twinkle 3s ease-in-out alternate infinite; }
  .stars::after {
    content: ""; transform: translate(3vw,-6vh) scale(.85);
    box-shadow: var(--points); animation: twinkle 2.1s ease-in-out alternate-reverse infinite;
  }
  .meteor {
    position: absolute; top: 4%; right: 3%; width: 15vw; height: 2px;
    background: linear-gradient(90deg, white, #c3eaff50, transparent);
    transform-origin: left; opacity: 0; animation: streak 9s ease-in infinite 1s;
  }
  .meteor + .meteor { left: 25%; top: 14%; animation-delay: 5s; }
  @keyframes twinkle { from { opacity: .48; } to { opacity: 1; } }
  @keyframes streak {
    0% { transform: rotate(-27deg) scaleX(.05); opacity: 0; }
    4% { opacity: 1; }
    13%, 100% { transform: rotate(-27deg) translateX(-32vw); opacity: 0; }
  }
  @media(prefers-reduced-motion: reduce) {
    .world *, .stars::after { animation: none !important; transition: none !important; }
  }

  .celestial {
    position: absolute; top: 0; left: 0; width: 100%; height: 100%;
    pointer-events: none; transition: transform .65s ease-out, opacity .65s;
  }
  .celestial::before, .celestial svg {
    position: absolute; transform: translate(-50%, -50%);
  }
  .celestial::before {
    content: ""; width: min(70vw, 700px); aspect-ratio: 1;
    background: radial-gradient(closest-side, #fffedb 8%, #ffc97c96 20%, #ffb46850 42%, transparent);
  }
  .sky-moon::before {
    width: min(45vw, 380px); opacity: var(--shine);
    background: radial-gradient(closest-side, #e4f8ffb3, #bdd9ff40 30%, transparent);
  }
  .sky-moon svg { width: clamp(40px, 5vw, 80px); }
  .sky-sun::after {
    content: ""; position: absolute; width: clamp(42px, 6vw, 85px); aspect-ratio: 1;
    border-radius: 50%; background: linear-gradient(#fffde5,#ffdb77);
    transform: translate(-50%,-50%); box-shadow: 0 0 28px #ffebaa;
  }
</style>
<div class="world" aria-hidden="true">
  <div class="starfield"><i class="stars"></i><i class="meteor"></i><i class="meteor"></i></div>
  <div class="celestial sky-sun"></div>
  <div class="celestial sky-moon">
    <svg viewBox="-24 -24 48 48">
      <circle r="22" fill="#253756" stroke="#b3cdf0" stroke-opacity=".45" stroke-width=".5"/>
      <path fill="#f7fcff" transform="rotate(20)" id="sky-phase"/>
      <g fill="#6c82a7" opacity=".19">
        <circle cx="-11" cy="5" r="4"/><circle cx="-6" cy="12" r="2"/>
        <circle cx="8" cy="-8" r="5.6"/><circle cx="13" cy="2" r="2.4"/>
      </g>
    </svg>
  </div>
</div>
`;
function positionDisc(disc, body, intensity) {
    const angle = Math.PI * body.progress;
    const x = 50 - 42 * Math.cos(angle);
    const y = 74 - 57 * Math.sin(angle);
    disc.style.transform = `translate(${x}%, ${y}%)`;
    disc.style.opacity = String(body.up ? intensity : 0);
}
/** A decorative weather layer with no chart, panel, text or input handlers. */
export class SunriseSunsetOpen extends HTMLElement {
    root = this.attachShadow({ mode: "open" });
    atmosphere;
    times = sampleTimes;
    timer;
    lastPhase;
    constructor() {
        super();
        this.root.append(backgroundTemplate.content.cloneNode(true));
        this.root.querySelector(".stars").style.setProperty("--points", Array.from({ length: 125 }, (_, i) => `${i * 37.713 % 100}vw ${(i * i * 1.319 + 9) % 85}vh 0 ${i % 5 === 0 ? ".85" : i % 2 === 0 ? ".35" : "-.1"}px #ffffff`).join(","));
        this.atmosphere = createAtmosphere(this.root.querySelector(".world"));
    }
    set props(value) {
        this.times = { ...value };
        if (this.isConnected)
            this.update();
    }
    get props() { return { ...this.times }; }
    connectedCallback() {
        document.addEventListener("visibilitychange", this.update);
        this.update();
    }
    disconnectedCallback() {
        clearTimeout(this.timer);
        document.removeEventListener("visibilitychange", this.update);
        this.atmosphere.disconnect();
    }
    update = () => {
        clearTimeout(this.timer);
        const state = skyState(this.times);
        const weather = normalizeWeather(this.times.weather);
        this.atmosphere.update(weather, state);
        const phase = this.times.moonPhase ?? .84;
        const moon = this.root.querySelector(".sky-moon");
        if (phase !== this.lastPhase) {
            const face = moonFace(phase);
            this.root.querySelector("#sky-phase").setAttribute("d", face.path);
            moon.style.setProperty("--shine", String(Math.sqrt(face.light)));
            this.lastPhase = phase;
        }
        const light = conditions[weather].transmission;
        positionDisc(this.root.querySelector(".sky-sun"), state.sun, light);
        positionDisc(moon, state.moon, Math.max(.32, light) * (state.night + state.dusk * .45));
        const starVisibility = weather === "clear"
            ? state.night
            : (weather === "cloudy" || weather === "haze" || weather === "wind" || weather === "smog")
                ? state.night * .45
                : 0;
        this.root.querySelector(".starfield").style.opacity = String(starVisibility);
        if (this.times.now === undefined && !document.hidden) {
            this.timer = window.setTimeout(this.update, 60000 - Date.now() % 60000);
        }
    };
}
if (!customElements.get("sunrise-sunset-open"))
    customElements.define("sunrise-sunset-open", SunriseSunsetOpen);

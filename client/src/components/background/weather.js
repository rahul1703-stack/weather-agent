import { precipitation } from "./precipitation.js";
import { conditions } from "./conditions.js";
const asset = (name) => `${import.meta.env.BASE_URL}sky/${name}`;
const stills = matchMedia("(prefers-reduced-motion: reduce)");
const streams = new Map();
// Instances using the same sky share a decoder. Copy frames only at the video's native cadence.
function subscribe(name, screen) {
    if (name === "night" || stills.matches || !("requestVideoFrameCallback" in HTMLVideoElement.prototype))
        return;
    let stream = streams.get(name);
    if (!stream) {
        const video = document.createElement("video");
        video.muted = video.loop = video.playsInline = true;
        video.src = asset(name + ".webm");
        const screens = new Set();
        stream = { video, screens };
        streams.set(name, stream);
        const onFrame = () => {
            if (!screens.size)
                return;
            for (const copy of screens)
                copy(video);
            video.requestVideoFrameCallback(onFrame);
        };
        video.requestVideoFrameCallback(onFrame);
        void video.play().catch(() => { });
    }
    stream.screens.add(screen);
    const { video, screens } = stream;
    return () => {
        screens.delete(screen);
        if (!screens.size) {
            streams.delete(name);
            video.pause();
            video.removeAttribute("src");
            video.load();
        }
    };
}
const effects = document.createElement("template");
effects.innerHTML = `
<style>
  :host { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
  .scene, .film, .light, .ridge, .vapor, canvas, .grade {
    position: absolute; inset: 0; width: 100%; height: 100%;
  }
  .film, .film canvas { background-position: center; background-size: cover; }
  .film canvas { object-fit: cover; }
  .scene[data-sky="gold"][data-dawn] .film { transform: scaleX(-1); }
  .light, .vapor, .grade, .ridge, .film { transition: opacity .8s ease, filter .8s ease; }
  .light { background: linear-gradient(#46244935, #ff975438 50%, #ff975aee); }
  .grade { background: linear-gradient(#04132e, #122848); }
  .ridge {
    top: auto; bottom: -8px; left: -3%; height: min(44%, 38vw); width: 106%;
    background: url("${asset("terrain.webp")}") center bottom / 100% 100% no-repeat;
    transform: var(--terrain-shift); transition: filter .8s, transform 1s ease-out;
  }
  .vapor { left: -23%; width: 146%; inset-block: auto -5%; height: 56%;
    background: url("${asset("fog.webp")}") center / 100% 100%;
    animation: vapor 14s ease-in-out infinite alternate;
  }
  .scene[data-weather="clear"] .vapor { display: none; }
  .scene:is([data-weather="mist"],[data-weather="fog"],[data-weather="blizzard"],
    [data-weather="dust"],[data-weather="smoke"],[data-weather="smog"]) .vapor::after {
    content: ""; position: absolute; inset: -68% 0 20%; background: inherit;
    animation: vapor 10s ease-in-out alternate-reverse infinite;
  }
  .scene[data-weather="mist"] .vapor { height: 60%; }
  .scene[data-weather="storm"] .film { filter: contrast(1.22) brightness(.69); }
  .scene[data-weather="overcast"] .film { filter: grayscale(.72) brightness(.74); }
  .scene[data-weather="drizzle"] .film { filter: brightness(.82) saturate(1.45); }
  .scene[data-weather="showers"] .film { filter: contrast(1.14); }
  .scene[data-weather="hail"] .film { filter: hue-rotate(-25deg) brightness(.81); }
  .scene[data-weather="fog"] .vapor { height: 83%; }
  .scene[data-weather="smoke"] .vapor { height: 74%; filter: brightness(.54) sepia(.51); }
  .scene[data-weather="smog"] .vapor { filter: sepia(.64) brightness(.8); }
  .scene[data-weather="dust"] .vapor { filter: sepia(1) saturate(2.2); animation-duration: 4s; }
  .scene[data-weather="wind"] .vapor { animation-duration: 2.5s; }
  .scene[data-weather="blizzard"] .vapor { height: 84%; animation-duration: 2s; }
  .scene:is([data-weather="snow"],[data-weather="flurries"],[data-weather="blizzard"]) .ridge {
    background-color: #9ab6cc; background-blend-mode: screen;
    mask: url("${asset("terrain.webp")}") center / 100% 100% no-repeat;
  }
  .scene[data-weather="flurries"] .ridge { background-color: #435a6f; }

  /* Atmospheric scattering sits in front of the terrain and behind falling particles. */
  .veil { position: absolute; inset: 0; }
  [data-weather="fog"] .veil { background: linear-gradient(#afc6d997, #cbdbeae8 74%, #a4b7c87a); }
  [data-weather="haze"] .veil { background: linear-gradient(#efd8bc33, #ffe4bdab 72%, #efcdaf73); }
  [data-weather="smog"] .veil { background: linear-gradient(#82704655, #ac864ecc 72%, #7e634d70); }
  [data-weather="smoke"] .veil { background: linear-gradient(#27233394, #b15a32aa 69%, #39252980); }
  [data-weather="dust"] .veil { background: linear-gradient(#ce854985, #ce7633d1 75%, #8d4a298f); }
  [data-weather="snow"] .veil { background: linear-gradient(#6386ac70, #c9e2f86b); }
  [data-weather="blizzard"] .veil { background: linear-gradient(#8dadcab8, #d2ebffb3); }
  [data-weather="sleet"] .veil { background: linear-gradient(#58759678, #c1dafa62); }
  [data-weather="freezing-rain"] .veil {
    background: radial-gradient(ellipse, #7ecbff11 42%, #9dd9ff8a 84%, #dcf7ffed);
    box-shadow: inset 0 0 24px #dcf7ff90;
  }
  @keyframes vapor { from { transform: translateX(-10%); } to { transform: translateX(10%); } }
  @media (max-aspect-ratio: 1/1) {
    .ridge { width: 145%; left: -22%; height: 29%; }
  }
  @media (prefers-reduced-motion: reduce) {
    *, *::after { transition: none !important; animation: none !important; }
  }
</style>
<div class="scene">
  <div class="film"><canvas></canvas></div>
  <div class="light"></div>
  <slot></slot>
  <div class="ridge"></div>
  <div class="vapor"></div>
  <div class="veil"></div>
  <div class="grade"></div>
  <canvas class="rain"></canvas>
</div>`;
export function createAtmosphere(host) {
    const root = host.attachShadow({ mode: "open" });
    root.append(effects.content.cloneNode(true));
    const el = (selector) => root.querySelector(selector);
    const scene = el(".scene"), film = el(".film"), ridge = el(".ridge");
    const light = el(".light"), grade = el(".grade"), vapor = el(".vapor");
    const sky = root.querySelector("canvas");
    const rain = root.querySelector(".rain");
    const ctx = sky.getContext("2d");
    sky.width = 1152;
    sky.height = sky.width * 9 / 16;
    let weather = "clear", skyName = "", visible = false, connected = false;
    let started = performance.now();
    let fade;
    let unsubscribe, stopParticles;
    const copy = (source) => ctx.drawImage(source, 0, 0, sky.width, sky.height);
    const active = () => connected && visible && !document.hidden;
    function refreshParticles() {
        stopParticles?.();
        stopParticles = undefined;
        const { drops, particles } = conditions[weather];
        if ((drops || particles) && active())
            stopParticles = precipitation(rain, weather, stills.matches, started);
    }
    function refresh() {
        if (stills.matches || !active())
            fade?.cancel();
        unsubscribe?.();
        unsubscribe = undefined;
        if (active())
            unsubscribe = subscribe(skyName, copy);
        refreshParticles();
    }
    const size = new ResizeObserver(([entry]) => {
        const { width, height } = entry.contentRect;
        const ratio = Math.min(1, 1400 / Math.max(width, height));
        rain.width = Math.max(1, Math.round(width * ratio));
        rain.height = Math.max(1, Math.round(height * ratio));
        refreshParticles();
    });
    const observer = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        refresh();
    });
    function disconnect() {
        connected = visible = false;
        observer.disconnect();
        size.disconnect();
        document.removeEventListener("visibilitychange", refresh);
        stills.removeEventListener("change", refresh);
        refresh();
    }
    function update(next, { night, dawn, dusk }) {
        if (!connected) {
            connected = true;
            size.observe(host);
            observer.observe(host);
            document.addEventListener("visibilitychange", refresh);
            stills.addEventListener("change", refresh);
        }
        const twilight = Math.max(dawn, dusk);
        const clear = next === "clear";
        const profile = conditions[next];
        const name = !clear ? profile.film : night > .52 ? "night" : twilight > .28 ? "gold" : "day";
        const changed = next !== weather;
        if (changed)
            started = performance.now();
        weather = next;
        if (changed || !scene.dataset.weather)
            scene.dataset.weather = weather;
        scene.toggleAttribute("data-dawn", dawn > dusk);
        if (skyName !== name) {
            fade?.cancel();
            if (skyName && active() && !stills.matches) {
                const previous = document.createElement("canvas");
                previous.width = sky.width;
                previous.height = sky.height;
                previous.getContext("2d").drawImage(sky, 0, 0);
                previous.style.backgroundImage = film.style.backgroundImage;
                film.append(previous);
                fade = previous.animate([{ opacity: 1 }, { opacity: 0 }], 750);
                fade.oncancel = fade.onfinish = () => previous.remove();
            }
            skyName = scene.dataset.sky = name;
            film.style.backgroundImage = `url("${asset(name + ".webp")}")`;
            ctx.clearRect(0, 0, sky.width, sky.height);
            refresh();
        }
        else if (changed)
            refreshParticles();
        light.style.opacity = String(twilight * (clear ? .78 : .42));
        grade.style.opacity = String(night * (clear ? .04 : .32));
        vapor.style.opacity = String(profile.vapor * (1 - night * .35));
        const dim = profile.terrain * (1 - .38 * night - .18 * twilight);
        ridge.style.filter = `brightness(${dim}) sepia(${twilight * .6})`;
    }
    return { update, disconnect };
}

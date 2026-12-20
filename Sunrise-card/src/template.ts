import { horizon, moonArc, sunArc } from "./sky.js";

const rays = Array.from({ length: 8 }, (_, i) =>
  `<path transform="rotate(${i * 45})" d="M0 -30v-10"/>`).join("");

const events = ["Sunrise", "Sunset", "Moonrise", "Moonset"];

export const template = document.createElement("template");
template.innerHTML = `
<style>
  :host {
    display: block;
    container-type: inline-size;
    font-family: inherit;
    font-variant-numeric: tabular-nums;
    color: white;
  }
  .card {
    isolation: isolate;
    position: relative;
    border-radius: clamp(20px, 4cqw, 28px);
    padding: clamp(16px, 4.3cqw, 32px);
    padding-top: clamp(14px, 3.4cqw, 26px);
    background: linear-gradient(#6a9bdbf5, #3f66a3f5);
    backdrop-filter: blur(14px);
    box-shadow: 0 14px 42px -14px #143f7759, inset 0 1px 0 #ffffff29;
  }
  .layer, .card::after {
    position: absolute;
    inset: 0;
    z-index: -1;
    border-radius: inherit;
    opacity: 0;
    transition: opacity 900ms ease;
  }
  .dawn { background: linear-gradient(#718bd0, #b88385); }
  .dusk { background: linear-gradient(#586db3, #a9657c); }
  .night { background: linear-gradient(#1a3262, #0b1c3d); }
  .card::after {
    content: "";
    opacity: 1;
    background: rgb(255 255 255 / 8%);
    border: 1px solid #ffffff40;
  }
  @media (prefers-color-scheme: dark) {
    .card::after { background: rgb(12 36 78 / 16%); }
  }
  header, .event {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  h2 {
    margin: 0;
    font-size: clamp(16px, 4.9cqw, 22px);
    font-weight: 500;
    letter-spacing: -.025em;
    line-height: 1.4;
  }
  svg {
    display: block;
    width: 100%;
    overflow: visible;
    margin: clamp(20px, 4cqw, 30px) 0 clamp(12px, 1.8cqw, 14px);
  }
  .events {
    display: grid;
    grid-template-columns: 1fr 1fr;
    row-gap: clamp(13px, 2.4cqw, 18px);
    line-height: 1.2;
  }
  .event { justify-content: start; gap: clamp(5px, 1.9cqw, 14px); }
  .event:nth-child(even) { justify-content: end; }
  .label { font-size: clamp(13px, 4.3cqw, 22px); color: #ffffff99; }
  time {
    font-size: clamp(17px, 5.4cqw, 30px);
    font-weight: 600;
    letter-spacing: -.015em;
  }
  @container (max-width: 480px) {
    .symbol { transform: scale(1.18); }
  }
  @container (max-width: 270px) {
    .event { flex-direction: column; align-items: start; }
    .event:nth-child(even) { align-items: end; }
  }
  #lunar { transition: stroke 900ms ease; }
  .halo { transform-box: fill-box; transform-origin: center; }
  .rays { transform-origin: 0 0; }
  .ready .halo { animation: breathe 2s ease-in-out infinite alternate; }
  .ready #moon .halo { animation-duration: 3s; }
  .ready .rays { animation: turn 60s linear infinite; }
  .card:not(.ready) time, .card:not(.ready) svg { opacity: 0; }
  .enter time { animation: reveal 500ms ease-out calc(180ms + var(--i) * 90ms) backwards; }
  @keyframes reveal {
    from { opacity: 0; transform: translateY(6px); }
  }
  @keyframes breathe {
    from { transform: scale(1); opacity: .5; }
    to { transform: scale(1.15); opacity: .8; }
  }
  @keyframes turn { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) {
    .layer, #lunar { transition: none; }
    .ready .halo, .ready .rays, .enter time { animation: none; }
  }
</style>
<section class="card">
  <div class="layer dawn"></div><div class="layer dusk"></div><div class="layer night"></div>
  <header><h2>Sunrise &amp; sunset</h2><slot name="controls"></slot></header>
  <svg viewBox="0 0 1000 260" role="img">
    <defs>
      <linearGradient id="gold">
        <stop stop-color="#f5c93a" stop-opacity=".24"/>
        <stop offset=".28" stop-color="#f5c93a"/>
        <stop offset=".6" stop-color="#ffe9a0"/>
      </linearGradient>
      <radialGradient id="sunlight">
        <stop stop-color="#ffee94" stop-opacity=".94"/>
        <stop offset=".68" stop-color="#ffdc59" stop-opacity=".44"/>
        <stop offset="1" stop-color="#ffdb6a" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="moonlight">
        <stop stop-color="white" stop-opacity=".6"/>
        <stop offset="1" stop-color="#c6e5ff" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <path d="M0 ${horizon}H1000" stroke="white" stroke-opacity=".38" stroke-width="2"/>
    <g fill="none" stroke-width="7" stroke-linecap="round" stroke-dasharray="1" stroke-dashoffset="1">
      <path id="lunar" d="${moonArc}" pathLength="1" stroke="#2f4f85" stroke-opacity=".52"/>
      <path id="solar" d="${sunArc}" pathLength="1" stroke="white" stroke-opacity=".32"/>
      <path id="trail" d="${sunArc}" pathLength="1" stroke="url(#gold)"/>
    </g>
    <g id="moon" opacity="0"><g class="symbol">
      <circle r="37" fill="white" fill-opacity=".14"/>
      <circle class="halo" r="51" fill="url(#moonlight)"/>
      <path fill="white" d="M-5 -21 A22 22 0 1 0 21 6 A19 19 0 0 1 -5 -21Z"/>
    </g></g>
    <g id="sun" opacity="0"><g class="symbol">
      <circle class="halo" r="66" fill="url(#sunlight)"/>
      <circle r="49" fill="#ffe58b" fill-opacity=".14"/>
      <circle r="21.5" fill="currentColor"/>
      <g class="rays" stroke="currentColor" stroke-linecap="round" stroke-width="6">${rays}</g>
    </g></g>
  </svg>
  <div class="events" aria-hidden="true">
    ${events.map((label, i) => `<div class="event">
      <span class="label">${label}</span><time style="--i:${i}"></time>
    </div>`).join("")}
  </div>
</section>`;

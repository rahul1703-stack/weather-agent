import { type SkyTimes } from "./sky.js";
export type { SkyTimes, Time } from "./sky.js";
export declare class SunriseSunset extends HTMLElement {
    private root;
    private card;
    private solar;
    private lunar;
    private trail;
    private sun;
    private moveSun;
    private moveMoon;
    private reduced;
    private observer?;
    private timer?;
    private frame;
    private started;
    private times;
    private position;
    constructor();
    set props(value: SkyTimes);
    get props(): SkyTimes;
    connectedCallback(): void;
    disconnectedCallback(): void;
    private start;
    /** Replay the entrance, e.g. from the standalone test clock. */
    replay(): void;
    private refresh;
    private update;
    private animateSky;
}
declare global {
    interface HTMLElementTagNameMap {
        "sunrise-sunset": SunriseSunset;
    }
}

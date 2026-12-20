export type Time = Date | string;
export interface SkyTimes {
    sunrise: Time;
    sunset: Time;
    moonrise: Time;
    moonset: Time;
    /** Omit to follow the clock. Strings are local wall times, e.g. "13:45". */
    now?: Time;
    /** IANA location for Date inputs and the live clock. Defaults to the device zone. */
    timeZone?: string;
}
export declare const sampleTimes: {
    sunrise: string;
    sunset: string;
    moonrise: string;
    moonset: string;
};
export declare const horizon = 226;
export declare function arc(left: number, right: number, height: number): string;
export declare const sunArc: string;
export declare const moonArc: string;
export declare function minutes(value: Time, zone?: string): number;
export declare function clockTime(value: number): string;
export declare function skyState({ sunrise, sunset, moonrise, moonset, now, timeZone }: SkyTimes): {
    sun: {
        progress: number;
        up: boolean;
    };
    moon: {
        progress: number;
        up: boolean;
    };
    dawn: number;
    dusk: number;
    night: number;
    labels: string[];
};
export declare function travel(progress: number): number;

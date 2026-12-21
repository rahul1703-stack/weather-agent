function scenePreset(label, film, transmission, vapor, terrain, drops = 0, particles = 0) {
    return { label, film, transmission, vapor, terrain, drops, particles };
}
export const conditions = {
    clear: scenePreset("Clear", "day", 1, 0, 1),
    cloudy: scenePreset("Cloudy", "cloud", .21, .17, .81),
    overcast: scenePreset("Overcast", "mist", .03, .25, .69),
    rain: scenePreset("Rain", "storm", .05, .33, .62, 560),
    drizzle: scenePreset("Drizzle", "mist", .13, .55, .76, 280),
    showers: scenePreset("Showers", "shower", .33, .23, .78, 670),
    "freezing-rain": scenePreset("Freezing Rain", "storm", .05, .4, .8, 410),
    sleet: scenePreset("Sleet", "shower", .07, .43, .83, 230, 340),
    snow: scenePreset("Snow", "cloud", .12, .53, 1, 0, 780),
    flurries: scenePreset("Flurries", "day", .65, .17, 1, 0, 170),
    blizzard: scenePreset("Blizzard", "storm", 0, .94, .95, 0, 1500),
    storm: scenePreset("Storm", "storm", 0, .33, .62, 930),
    fog: scenePreset("Fog", "mist", .07, 1, .78),
    mist: scenePreset("Mist", "mist", .48, .79, .81),
    haze: scenePreset("Haze", "day", .62, .37, .95),
    smog: scenePreset("Smog", "mist", .21, .7, .75),
    smoke: scenePreset("Smoke", "storm", .12, .92, .55, 0, 110),
    dust: scenePreset("Dust", "shower", .23, .81, .78, 0, 580),
    wind: scenePreset("Wind", "day", .85, .16, 1, 0, 58),
    hail: scenePreset("Hail", "storm", .03, .21, .7, 90, 345)
};
export function normalizeWeather(weather = "clear") {
    if (weather === "sunny")
        return "clear";
    if (weather === "light-rain")
        return "drizzle";
    if (weather === "thunderstorm")
        return "storm";
    return weather;
}
// An accelerated tour, with clear skies at the four time presets.
const hourly = [
    "clear", "flurries", "snow", "blizzard", "sleet", "freezing-rain",
    "clear", "mist", "fog", "haze", "smog", "wind",
    "clear", "cloudy", "overcast", "drizzle", "rain", "clear",
    "dust", "smoke", "showers", "clear", "hail", "storm"
];
export function sampleCondition(minute) {
    return hourly[Math.floor(minute / 60)];
}

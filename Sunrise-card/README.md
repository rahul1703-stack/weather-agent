# Sunrise & sunset

Open **Sunrise-test.html** in a modern browser to run the demo offline. Select the clock to scrub the day, switch to a preset, follow the device clock, or replay the entrance. The demo starts at 12:46 with both bodies visible. The live clock changes the current time only. All four astronomical events are sample data.

## Use the card

Copy `dist/` into the app and import the component once in the browser. Place the tag alongside the other weather cards. The component inherits the surrounding font and uses its container's width. The landscape and clock controls belong to the demo.

```html
<sunrise-sunset></sunrise-sunset>
<script type="module">
  import "./dist/sunrise-sunset.js";

  const card = document.querySelector("sunrise-sunset");
  card.props = {
    sunrise: "06:34", sunset: "18:00",
    moonrise: "11:06", moonset: "23:08",
    now: "12:46"
  };
</script>
```

Assign a new `card.props` object whenever the forecast date or location changes. Replace the four sample values with your provider's local 24-hour `HH:mm` strings or JavaScript `Date` objects. Omit `now` to follow the clock. Pass an IANA `timeZone` such as `Asia/Kolkata` for a location different from the device's zone. Strings are already in the target location's time.

With strings, a moonset earlier than moonrise wraps through midnight. With dated events, supply the actual rise and following set, including the correct calendar dates. For an ongoing overnight interval, this may require yesterday's moonrise. Use an astronomy endpoint if your weather provider omits the lunar events. The card expects four valid times. Handle missing events such as polar day in the app before assigning props.

## Files and checks

- `src/sunrise-sunset.ts` registers the custom element and controls motion and clock updates.
- `src/template.ts` contains the scoped styles, labels, and SVG.
- `src/sky.ts` contains the public types and pure time, path, and easing helpers.
- `index.html` hosts the test controls and imports the compiled modules from `dist/`.

The compiled files include type declarations and need no runtime dependencies. To rebuild and run the helper tests with Node 22 or newer, run the following commands in this directory.

```sh
npx --package typescript@5.9.3 tsc -p .
node --test test/sky.test.mjs
```

Serve the directory over HTTP to test edits to the modules using `index.html`. The offline HTML is a self-contained snapshot.

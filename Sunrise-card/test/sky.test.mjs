import test from "node:test";
import assert from "node:assert/strict";
import { arc, clockTime, minutes, sampleTimes, skyState, travel } from "../dist/sky.js";

const at = (now, extra = {}) => skyState({ ...sampleTimes, ...extra, now });

test("sunrise, solar noon and sunset clamp and change visibility", () => {
  assert.deepEqual(at("03:00").sun, { progress: 0, up: false });
  assert.deepEqual(at("06:34").sun, { progress: 0, up: true });
  assert.deepEqual(at("12:17").sun, { progress: 0.5, up: true });
  assert.deepEqual(at("18:00").sun, { progress: 1, up: false });
  assert.deepEqual(at("23:59").sun, { progress: 1, up: false });
  assert.deepEqual(at("13:06").labels, ["06:34", "18:00", "11:06", "23:08"]);
});

test("moon visibility includes rise and excludes set", () => {
  assert.equal(at("11:05").moon.up, false);
  assert.equal(at("11:06").moon.up, true);
  assert.equal(at("17:07").moon.progress, 0.5);
  assert.equal(at("23:08").moon.up, false);
});

test("moon crosses midnight and is hidden during the day", () => {
  const times = { moonrise: "20:00", moonset: "04:00" };
  assert.equal(at("22:00", times).moon.progress, 0.25);
  assert.equal(at("00:00", times).moon.progress, 0.5);
  assert.deepEqual(at("02:00", times).moon, { progress: 0.75, up: true });
  assert.deepEqual(at("04:00", times).moon, { progress: 1, up: false });
  assert.equal(at("15:00", times).moon.up, false);
  assert.equal(at("19:59", times).moon.up, false);
});

test("Date inputs use the specified location and respect DST", () => {
  const times = {
    moonrise: new Date("2025-03-09T05:00Z"), moonset: new Date("2025-03-09T09:00Z"),
    timeZone: "America/New_York"
  };
  const state = at(new Date("2025-03-09T07:00Z"), times);
  assert.deepEqual(state.labels.slice(2), ["00:00", "05:00"]);
  assert.deepEqual(state.moon, { progress: 0.5, up: true });
  assert.equal(at(new Date("2025-03-10T07:00Z"), times).moon.up, false);
});

test("clock conversion and bounds", () => {
  for (let i = 0; i < 1440; i++) assert.equal(minutes(clockTime(i)), i);
  for (const time of ["24:00", "9:60", "00:60", "", new Date(NaN)]) {
    assert.throws(() => minutes(time), RangeError);
  }
  assert.deepEqual(at("11:06", { moonset: "11:06" }).moon, { progress: 0, up: false });
});

test("palette blends into dawn and dusk from either side", () => {
  assert.equal(at("00:00").night, 1);
  assert.equal(at("05:49").dawn, 0.5);
  assert.equal(at("06:34").dawn, 1);
  assert.equal(at("12:17").night, 0);
  assert.equal(at("17:15").dusk, 0.5);
  assert.equal(at("18:45").night, 0.5);
});

test("curve has centered apex, travel is monotone and bounded", () => {
  assert.match(arc(0, 100, 100), /^M0 226 C.*50 126 S.*100 226$/s);
  assert.equal(travel(-0.2), 0);
  assert.equal(travel(1.2), 1);
  for (let i = 0; i < 100; i++) assert.ok(travel(i / 100) < travel((i + 1) / 100));
});

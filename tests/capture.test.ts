import assert from "node:assert/strict";
import test from "node:test";
import { parseCapture } from "../src/capture";
test("captures clock times and durations across a local calendar boundary", () => {
  const now = new Date(2026, 11, 31, 23, 15);
  for (const [token, expected] of [
    ["@5pm", "17:00"],
    ["@17:00", "17:00"],
    ["@2h", "01:15"],
    ["@12am", "00:00"],
  ]) {
    assert.deepEqual(parseCapture("Review " + token, now), {
      title: "Review",
      dueAt: "2027-01-01T" + expected,
    });
  }
  for (const text of [
    "Review @13pm",
    "Review @11:60",
    "@5pm",
    "Review @2h later",
  ]) {
    assert.deepEqual(parseCapture(text, now), { title: text, dueAt: null });
  }
});

#!/usr/bin/env node
// Let Oracle find ChatGPT's effort ("power") slider control in the picker
// layout rolled out by 2026-12-11.
//
// Before: the slider's keyboard owner (role="menuitem", aria-label "Power")
// wrapped the [data-model-picker-power-slider] container. Now the container
// wraps the menuitem. thinkingTime.js resolve() only looked upward with
// slider.closest('[role="menuitem"]'), found nothing, and every Pro run failed
// closed: "Thinking time: selection unverified (requested Pro); refusing to
// submit without confirmed Pro." Oracle 0.25.0 and 0.26.0 both have this line.
//
// The fix also looks inside the container. Every other check is unchanged: the
// aria-describedby label ("Pro, 5 of 5.") and the thumb's aria-valuenow still
// have to agree before Oracle reports Pro as selected.
//
// The installer applies this patch and the oracle wrapper reapplies it.
// Drop it once upstream ships a fix.
//
// Usage:  node patch-power-slider.mjs [--check] [--revert]

import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const MARKER = "/* oracle power-slider patch */";
const ANCHOR = `        const control = slider?.closest?.('[role="menuitem"]');`;
const REPLACEMENT = `        const control = slider?.closest?.('[role="menuitem"]') ?? slider?.querySelector?.('[role="menuitem"]'); ${MARKER}`;

const mode = process.argv.includes("--revert")
  ? "revert"
  : process.argv.includes("--check")
    ? "check"
    : "apply";

const target = path.join(
  import.meta.dirname,
  "node_modules/@steipete/oracle/dist/src/browser/actions/thinkingTime.js",
);
const backup = `${target}.orig-power-slider`;

if (!existsSync(target)) {
  console.error(`patch-power-slider: not found: ${target}`);
  process.exit(1);
}

const source = readFileSync(target, "utf8");
const patched = source.includes(MARKER);

if (mode === "check") {
  console.log(patched ? `patched: ${target}` : `NOT patched: ${target}`);
  process.exit(patched ? 0 : 1);
}

if (mode === "revert") {
  if (!existsSync(backup)) {
    console.error(`patch-power-slider: no backup at ${backup}`);
    process.exit(1);
  }
  copyFileSync(backup, target);
  console.log(`reverted ${target}`);
  process.exit(0);
}

if (patched) {
  console.log(`patch-power-slider: already applied to ${target}`);
  process.exit(0);
}

const hits = source.split(ANCHOR).length - 1;
if (hits !== 1) {
  console.error(`patch-power-slider: anchor matched ${hits} times, expected 1. Oracle's dist changed; update this patch.`);
  process.exit(1);
}

if (!existsSync(backup)) copyFileSync(target, backup);
writeFileSync(target, source.replace(ANCHOR, REPLACEMENT), "utf8");
console.log(`patched ${target}\nbackup  ${backup}`);

#!/usr/bin/env node
// Make Oracle's Astra target (gpt-6-astra / gpt-6-pro / latest) select ChatGPT's "Latest" radio (Andreas 2026-12-12).
//
// ChatGPT's picker now lists "Latest", "GPT-6.2", "GPT-6", "GPT-5.6" and "Pro" as separate radios. Oracle 0.25.0
// still treats "GPT-6" and "Latest" as the same target and prefers "GPT-6" when both exist, and it accepts an
// already-checked "GPT-6" as satisfying the request. So every Astra run landed on GPT-6 instead of Latest.
// `--model latest` does not help: it maps to the label "GPT-6.2 Astra", which the picker does not have.
//
// This patch narrows the Astra target to the exact "Latest" labels (and the localized 最新 / 최신):
//   modelSelection.js  isGpt6ModelLabel accepts only Latest; option scoring no longer prefers GPT-6; the closed-picker
//                      "6 …" pill (GPT-6's pill) no longer counts as evidence; the Node-side check no longer accepts GPT-6.
//   thinkingTime.js    the effort step's checked-radio guard accepts only Latest.
// It fails closed: if ChatGPT drops the "Latest" radio, Astra runs refuse instead of silently picking another model.
//
// The installer applies this patch and the oracle wrapper reapplies it. Drop it once upstream selects "Latest".
// Usage:  node patch-latest-label.mjs [--check] [--revert]

import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const MARKER = "/* oracle latest-label patch */";
const root = path.join(import.meta.dirname, "node_modules/@steipete/oracle/dist/src/browser/actions");
const FILES = [
  {
    file: path.join(root, "modelSelection.js"),
    edits: [
      [`return label === 'GPT-6' || label === 'Latest' || label === '最新' || label === '최신';`,
       `return label === 'Latest' || label === '最新' || label === '최신'; ${MARKER}`],
      [`return (node.textContent ?? '').trim() === 'GPT-6' ? 2000 : 1900;`,
       `return 2000; ${MARKER}`],
      [`if (gpt6ButtonSelected()) return 'GPT-6';`,
       `if (gpt6ButtonSelected()) return 'GPT-6 (not Latest)'; ${MARKER}`],
      [`return gpt6ButtonSelected();`,
       `return false; ${MARKER}`],
      [`resolvedLabel.normalize("NFC").trim() === "GPT-6" ||`,
       `false ${MARKER} ||`],
    ],
  },
  {
    file: path.join(root, "thinkingTime.js"),
    edits: [
      [`if (!['GPT-6', 'Latest', '最新', '최신'].includes(`,
       `if (!['Latest', '最新', '최신'].includes( ${MARKER}`],
    ],
  },
];

const mode = process.argv.includes("--revert") ? "revert" : process.argv.includes("--check") ? "check" : "apply";
let failed = false;
for (const { file, edits } of FILES) {
  const backup = `${file}.orig-latest-label`;
  if (!existsSync(file)) { console.error(`patch-latest-label: not found: ${file}`); process.exit(1); }
  const source = readFileSync(file, "utf8");
  const patched = edits.every(([, after]) => source.includes(after));
  if (mode === "check") { console.log(`${patched ? "patched" : "NOT patched"}: ${file}`); if (!patched) failed = true; continue; }
  if (mode === "revert") {
    if (!existsSync(backup)) { console.error(`patch-latest-label: no backup at ${backup}`); failed = true; continue; }
    copyFileSync(backup, file); console.log(`reverted ${file}`); continue;
  }
  if (patched) { console.log(`already patched: ${file}`); continue; }
  let next = source;
  for (const [before, after] of edits) {
    const count = next.split(before).length - 1;
    if (count !== 1) { console.error(`patch-latest-label: expected 1 anchor in ${path.basename(file)}, found ${count}: ${before}`); process.exit(1); }
    next = next.replace(before, after);
  }
  if (!existsSync(backup)) copyFileSync(file, backup);
  writeFileSync(file, next);
  console.log(`patched ${file}`);
}
process.exit(failed ? 1 : 0);

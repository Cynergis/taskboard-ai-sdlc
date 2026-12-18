/**
 * Operate, step "Detect": checks the merged product against fixed thresholds. Code only, no model.
 * Usage: node scripts/operate-detect.mjs <output folder>
 * Writes findings.json and findings.md there, and tells GitHub Actions whether a threshold was breached.
 *
 * A threshold is breached when there is:
 * - a known vulnerability of moderate severity or worse in a dependency (CI already blocks high and critical);
 * - a dependency that is a major version behind;
 * - a test that fails in every run, or a flaky test: one that passes in some runs and fails in others.
 */
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** How many times the tests run. One run cannot tell a flaky test from a broken one. */
export const RUNS = 3;
const BREACHING = ["moderate", "high", "critical"];
const major = (version) => Number.parseInt(String(version).replace(/^\D+/, ""), 10);

/** `audit` is the output of `npm audit --json`. */
export function vulnerabilities(audit) {
  return Object.entries(audit?.vulnerabilities ?? {})
    .filter(([, v]) => BREACHING.includes(v.severity))
    .map(([name, v]) => ({ name, severity: v.severity, fixAvailable: Boolean(v.fixAvailable) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** `outdated` is the output of `npm outdated --json`. */
export function behind(outdated) {
  const all = Object.entries(outdated ?? {})
    .map(([name, v]) => ({ name, current: v.current, latest: v.latest }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const isMajor = (p) => major(p.latest) > major(p.current);
  return { major: all.filter(isMajor), minor: all.filter((p) => !isMajor(p)) };
}

/** `runs` is one list per run, of { name, passed }. A test missing from a run counts as failed in it. */
export function unstable(runs) {
  const names = [...new Set(runs.flatMap((run) => run.map((t) => t.name)))].sort();
  const passes = (name) => runs.filter((run) => run.some((t) => t.name === name && t.passed)).length;
  return {
    failing: names.filter((n) => passes(n) === 0),
    flaky: names.filter((n) => passes(n) > 0 && passes(n) < runs.length).map((n) => ({ name: n, passed: passes(n), runs: runs.length })),
  };
}

export function summarise({ audit, outdated, runs }) {
  const found = { vulnerabilities: vulnerabilities(audit), outdated: behind(outdated), tests: { runs: runs.length, ...unstable(runs) } };
  const breached = found.vulnerabilities.length + found.outdated.major.length + found.tests.failing.length + found.tests.flaky.length > 0;
  return { breached, ...found };
}

/** The findings as text for an issue. Names come from package files and test titles, so they are written as code. */
export function markdown(found) {
  const code = (text) => "`" + String(text).replaceAll("`", "'") + "`";
  const list = (items, line) => (items.length ? items.map((i) => `- ${line(i)}`).join("\n") : "- None");
  return [
    found.breached ? "At least one threshold is breached." : "No threshold is breached.",
    "### Vulnerable dependencies (moderate or worse)",
    list(found.vulnerabilities, (v) => `${code(v.name)}: ${v.severity}, ${v.fixAvailable ? "a fix is available" : "no fix yet"}`),
    "### Dependencies a major version behind",
    list(found.outdated.major, (p) => `${code(p.name)}: ${code(p.current)} installed, ${code(p.latest)} is the latest`),
    `### Tests that fail in all ${found.tests.runs} runs`,
    list(found.tests.failing, code),
    "### Flaky tests",
    list(found.tests.flaky, (t) => `${code(t.name)}: passed ${t.passed} of ${t.runs} runs`),
    `Not a breach: ${found.outdated.minor.length} dependencies have a newer minor or patch version.`,
  ].join("\n\n");
}

const json = (text) => {
  try { return JSON.parse(text); } catch { return null; }
};
const sh = (command, args, env = {}) =>
  spawnSync(command, args, { encoding: "utf8", maxBuffer: 2 ** 26, env: { ...process.env, ...env } });

function unitRun(tmp, i) {
  const file = join(tmp, `unit-${i}.json`);
  sh("npx", ["vitest", "run", "--reporter=json", `--outputFile=${file}`]);
  const report = existsSync(file) ? json(readFileSync(file, "utf8")) : null;
  if (!report) throw new Error("The unit and API tests produced no report.");
  return report.testResults.flatMap((f) => f.assertionResults.map((t) => ({ name: t.fullName, passed: t.status === "passed" })));
}

function browserRun(tmp, i) {
  const file = join(tmp, `browser-${i}.json`);
  sh("npx", ["playwright", "test", "--reporter=json"], { PLAYWRIGHT_JSON_OUTPUT_NAME: file });
  const report = existsSync(file) ? json(readFileSync(file, "utf8")) : null;
  if (!report) throw new Error("The browser tests produced no report.");
  const walk = (suite) => [
    ...(suite.specs ?? []).map((s) => ({ name: `browser: ${s.title}`, passed: s.ok })),
    ...(suite.suites ?? []).flatMap(walk),
  ];
  return report.suites.flatMap(walk);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = resolve(process.argv[2] ?? "operate");
  const tmp = mkdtempSync(join(tmpdir(), "operate-"));
  mkdirSync(out, { recursive: true });
  // Both commands exit with 1 when they find something, so the exit code is not an error here.
  const audit = json(sh("npm", ["audit", "--json"]).stdout);
  const outdated = json(sh("npm", ["outdated", "--json"]).stdout || "{}");
  if (!audit || !outdated) throw new Error("npm audit or npm outdated gave no readable answer, so nothing was checked.");
  const runs = Array.from({ length: RUNS }, (_, i) => [...unitRun(tmp, i), ...browserRun(tmp, i)]);
  const found = summarise({ audit, outdated, runs });
  writeFileSync(join(out, "findings.json"), JSON.stringify(found, null, 2) + "\n");
  writeFileSync(join(out, "findings.md"), markdown(found) + "\n");
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `breached=${found.breached}\n`);
  console.log(markdown(found));
}

/**
 * Traceability: follows each requirement from the spec to the plan, the tests and the evidence.
 * Usage: node scripts/trace.mjs <feature> <spec|plan|tests|full>
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { testFiles } from "./flow.mjs";

const LEVELS = ["spec", "plan", "tests", "full"];

export function trace(root, feature, level) {
  const depth = LEVELS.indexOf(level);
  if (depth < 0) throw new Error(`Unknown level ${level}`);
  const dir = join(root, "specs", feature);
  const read = (name) => (existsSync(join(dir, name)) ? readFileSync(join(dir, name), "utf8") : null);
  const problems = [];

  const spec = read("spec.md");
  if (!spec) return { problems: [`specs/${feature}/spec.md is missing`], rows: [] };
  const requirements = [...spec.matchAll(/^### (R\d+)\b/gm)].map((m) => m[1]);
  const criteria = [...spec.matchAll(/^- \*\*(R\d+\.\d+)\*\*/gm)].map((m) => m[1]);
  if (!requirements.length) problems.push("spec.md has no requirement headings such as '### R1: ...'");
  for (const list of [requirements, criteria])
    for (const id of new Set(list.filter((x, i) => list.indexOf(x) !== i))) problems.push(`${id} is defined twice`);
  for (const r of requirements)
    if (!criteria.some((c) => c.startsWith(`${r}.`))) problems.push(`${r} has no acceptance criterion such as '- **${r}.1** ...'`);
  for (const c of criteria)
    if (!requirements.includes(c.split(".")[0])) problems.push(`${c} belongs to no requirement`);

  const mentions = (text, id) => new RegExp(`(?<![\\w.])${id.replace(".", "\\.")}(?![\\w]|\\.\\d)`).test(text);

  if (depth >= 1) {
    const plan = read("plan.md");
    if (!plan) problems.push("plan.md is missing");
    else for (const c of criteria) if (!mentions(plan, c)) problems.push(`plan.md does not map ${c} to files and tests`);
  }

  const titles = depth >= 2
    ? testFiles(root).flatMap((file) =>
        [...readFileSync(join(root, file), "utf8").matchAll(/\b(?:test|it|describe)(?:\.each\([\s\S]*?\))?\(\s*(["'`])([\s\S]*?)\1/g)]
          .map((m) => ({ file, title: m[2] })))
    : [];
  const report = depth >= 3 ? read("verification.md") : null;
  if (depth >= 3 && !report) problems.push("verification.md is missing");

  const rows = criteria.map((id) => {
    const tests = [...new Set(titles.filter((t) => mentions(t.title, id)).map((t) => t.file))];
    if (depth >= 2 && !tests.length) problems.push(`${id} has no test with its ID in the title`);
    const row = report?.split("\n").find((l) => l.startsWith("|") && mentions(l.split("|")[1] ?? "", id));
    const cells = row?.split("|").map((c) => c.trim()) ?? [];
    const evidence = [...(cells[3] ?? "").matchAll(/evidence\/[\w./-]+/g)].map((m) => m[0]);
    if (report) {
      if (!row) problems.push(`verification.md has no row for ${id}`);
      else {
        if (cells[2] !== "PASS") problems.push(`${id} is ${cells[2] || "blank"} in verification.md`);
        if (!evidence.length) problems.push(`${id} names no evidence file`);
        for (const e of evidence) if (!existsSync(join(dir, e))) problems.push(`${id}: ${e} does not exist`);
      }
    }
    return { id, tests, evidence };
  });
  return { problems, rows };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [feature, level = "full"] = process.argv.slice(2);
  const { problems, rows } = trace(process.cwd(), feature, level);
  for (const r of rows) console.log(`${r.id}  tests: ${r.tests.join(", ") || "-"}  evidence: ${r.evidence.join(", ") || "-"}`);
  for (const p of problems) console.error(`PROBLEM ${p}`);
  console.log(problems.length ? `Traceability failed: ${problems.length} problem(s)` : `Traceability passed (${level})`);
  process.exitCode = problems.length ? 1 : 0;
}

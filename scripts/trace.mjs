/**
 * Traceability: follows each requirement from the spec to the plan, its tasks, the commits, the tests and the evidence.
 * Usage: node scripts/trace.mjs <feature> <spec|plan|tests|full>
 * A file counts as named when its path appears in a task of plan.md, not anywhere in it. Limits: a change made by hand while merging main is not
 * seen. A repair is compared by what its tests assert, not by what they assert it on.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { assertions, baseOf, changedFiles, PRODUCT, testFiles, tryGit } from "./flow.mjs";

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

  const plan = depth >= 1 ? read("plan.md") : null;
  // The plan cuts the feature into tasks, '### T1: ...', and one task is one commit.
  const sections = plan ? plan.split(/^(?=#{1,3} )/m).filter((s) => /^### T\d+\b/.test(s)) : [];
  const tasks = sections.map((s) => /^### (T\d+)/.exec(s)[1]);
  // A file is named when a task names it. A mention elsewhere, such as "no change to ...", plans nothing.
  const named = sections.join("\n");
  if (depth >= 1) {
    if (!plan) problems.push("plan.md is missing");
    else {
      for (const c of criteria) if (!mentions(plan, c)) problems.push(`plan.md does not map ${c} to files and tests`);
      if (!tasks.length) problems.push("plan.md names no task such as '### T1: ...'. The feature is cut into tasks, and one task is one commit");
      for (const t of new Set(tasks.filter((x, i) => tasks.indexOf(x) !== i))) problems.push(`${t} is defined twice in plan.md`);
      sections.forEach((s, i) => { if (!criteria.some((c) => mentions(s, c))) problems.push(`${tasks[i]} names no criterion that it covers`); });
    }
  }

  if (depth >= 2 && plan) problems.push(...build(root, feature, named, tasks, read("deviations.md") ?? "", depth >= 3));

  // Only the test files that a task of the plan names count: another feature's test with the same ID proves nothing here.
  const titles = depth >= 2
    ? testFiles(root).filter((file) => !plan || named.includes(file)).flatMap((file) =>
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
        if (evidence.length && !evidence.some((e) => e.endsWith(".json"))) problems.push(`${id} needs a .json evidence file, which records the commit it was taken on`);
        for (const e of evidence) if (e.endsWith(".json") && existsSync(join(dir, e))) problems.push(...stale(root, id, e, readFileSync(join(dir, e), "utf8")));
      }
    }
    return { id, tests, evidence };
  });
  return { problems, rows };
}

/** What Build must leave behind: each change belongs to a task or is a repair, and nothing strays from the plan unsaid. */
function build(root, feature, named, tasks, deviations, finished) {
  const problems = [];
  const base = baseOf(root);
  // Every changed file counts, not only product code: the feature's own folder under specs/ is the one exception.
  for (const f of changedFiles(root).filter((f) => !f.startsWith(`specs/${feature}/`) && !named.includes(f))) {
    if (tryGit(root, "cat-file", "-e", `${base}:${f}`) == null) problems.push(`${f} is a new file that no task of plan.md names. That is not a small deviation: go back to the plan and its approval`);
    else if (!deviations.includes(f)) problems.push(`${f} changed and no task of plan.md names it. Write the file and the reason in specs/${feature}/deviations.md, and in the commit`);
  }
  const log = tryGit(root, "log", "--no-merges", "--no-renames", "--format=%x00%H%x09%s", "--name-status", `${base}..HEAD`) ?? "";
  const done = new Set();
  const product = new Map();
  for (const entry of log.split("\0").filter(Boolean)) {
    const [head, ...lines] = entry.trim().split("\n");
    const [hash, subject] = head.split("\t");
    const files = lines.filter(Boolean).map((l) => l.split("\t")).map((p) => ({ status: p[0], path: p.at(-1) })).filter((f) => PRODUCT.test(f.path));
    const name = `Commit ${hash.slice(0, 7)} "${subject}"`;
    if (files.length && /^Repair\b/i.test(subject)) {
      // The healer's repair: it may change how a browser test finds an element, and nothing that the test checks.
      for (const f of files) {
        const same = f.status === "M" && f.path.startsWith("tests/browser/")
          && assertions(tryGit(root, "show", `${hash}^:${f.path}`) ?? "") === assertions(tryGit(root, "show", `${hash}:${f.path}`) ?? "\0");
        if (!same) problems.push(`${name} is a repair, and in ${f.path} it changes more than how a browser test finds an element. A changed check goes to the feature engineer`);
      }
      continue;
    }
    const [, task, fix] = /^(T\d+)\b(\s+fix\b)?/.exec(subject) ?? [];
    // A task may change no product file, such as one that only adds seed data: its commit still counts as done.
    if (!tasks.includes(task)) {
      if (files.length) problems.push(`${name} changes product files and names no task of plan.md. Start its subject with the task, such as "${tasks[0] ?? "T1"} ...", or with "Repair" for a healer's repair`);
    } else {
      done.add(task);
      if (files.length && !fix) product.set(task, (product.get(task) ?? 0) + 1);
    }
  }
  for (const [task, count] of product) if (count > 1) problems.push(`${task} has ${count} commits that change product files. One task is one commit; a later correction starts with "${task} fix"`);
  if (finished) for (const t of tasks) if (!done.has(t)) problems.push(`${t} has no commit`);
  return problems;
}

/** Evidence is good for the code it was taken on. It records that commit, and code changed since makes it stale. */
function stale(root, id, file, text) {
  let commit;
  try { commit = JSON.parse(text).commit; } catch { return [`${id}: ${file} is not valid JSON`]; }
  if (typeof commit !== "string" || !/^[0-9a-f]{7,40}$/.test(commit)) return [`${id}: ${file} does not record the commit it was taken on, as "commit"`];
  if (tryGit(root, "merge-base", "--is-ancestor", commit, "HEAD") == null) return [`${id}: ${file} was taken on ${commit.slice(0, 7)}, which is not a commit of this branch`];
  // Commits of this branch made after the evidence, and work not yet committed. What main brought in is not counted.
  const since = (tryGit(root, "log", "--no-merges", "--format=", "--name-only", `${commit}..HEAD`, "--not", baseOf(root) ?? commit, "--", "src", "public") ?? "")
    + (tryGit(root, "diff", "--name-only", "HEAD", "--", "src", "public") ?? "")
    + (tryGit(root, "ls-files", "--others", "--exclude-standard", "--", "src", "public") ?? "");
  const files = [...new Set(since.split("\n").filter(Boolean))];
  return files.length ? [`${id}: ${file} is older than the code. Changed since ${commit.slice(0, 7)}: ${files.join(", ")}. Run the verifier again`] : [];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [feature, level = "full"] = process.argv.slice(2);
  const { problems, rows } = trace(process.cwd(), feature, level);
  for (const r of rows) console.log(`${r.id}  tests: ${r.tests.join(", ") || "-"}  evidence: ${r.evidence.join(", ") || "-"}`);
  for (const p of problems) console.error(`PROBLEM ${p}`);
  console.log(problems.length ? `Traceability failed: ${problems.length} problem(s)` : `Traceability passed (${level})`);
  process.exitCode = problems.length ? 1 : 0;
}

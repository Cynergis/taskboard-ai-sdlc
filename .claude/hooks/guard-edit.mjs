/** PreToolUse: decides whether a file may be written (or, for the test writer, read). Code only, no model. */
import { existsSync, readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { branchOf, FORBIDDEN, isMerged, parseBranch, planApproval, PRODUCT } from "../../scripts/flow.mjs";

const input = JSON.parse(readFileSync(0, "utf8"));
const root = process.env.CLAUDE_PROJECT_DIR ?? input.cwd;
const { tool_name: tool, tool_input: args, agent_type: agent = "" } = input;

function answer(permissionDecision, permissionDecisionReason) {
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision, permissionDecisionReason } }));
  process.exit(0);
}
const deny = (why) => answer("deny", why);

if (tool === "Bash") {
  // Matches submitting or dismissing a review, or a common way to write the gate state. A shell can do both in other
  // ways, so this stops an honest mistake, not a determined bypass. GitHub itself refuses an author's own approval.
  const command = (args.command ?? "").replace(/\\\n/g, " ");
  const reviews = command.split(/[\n;&|(]/).some((part) => {
    const [, call] = /^\s*(?:\w+=\S+\s+)*gh\s+(.*)$/s.exec(part) ?? [];
    return call !== undefined && (/^pr\s+review\b/.test(call)
      || (/^api\s/.test(call) && /\/(reviews|dismissals)\b/.test(call) && /(^|\s)(-X|--method|-f|-F|--field|--raw-field|--input)(\s|=|$)/.test(call)));
  });
  const writes = /(>|(^|[\n;&|(]\s*)(tee|cp|mv|rm|touch|sed)\b)[^\n;&|]*\.gate\//;
  if (reviews) deny("A review on GitHub belongs to a person. Ask the reviewing engineer to approve the pull request on GitHub.");
  if (writes.test(command)) deny("The gate state is not yours to change.");
  process.exit(0);
}

const target = args.file_path ?? args.path ?? args.notebook_path ?? args.fileName; // fileName: Playwright's generator
const path = target ? relative(root, resolve(input.cwd ?? root, target)) : "";

if (["Read", "Grep", "Glob"].includes(tool)) {
  if (agent === "test-writer" && !/^(specs|tests|docs)(\/|$)|^(package\.json|CLAUDE\.md)$/.test(path))
    deny("The test writer works from the spec and the plan. It may read only specs/, tests/, docs/, package.json and CLAUDE.md.");
  process.exit(0);
}

if (path.startsWith("..")) process.exit(0);

const { kind, feature } = parseBranch(branchOf(root));
if (kind === "chore") process.exit(0);
if (FORBIDDEN.some((f) => f.test(path)))
  deny(`${path} is a control file. A feature branch may not change it; use a chore/* branch with its own pull request.`);

if (PRODUCT.test(path)) {
  if (kind !== "feature") deny(`Product code changes only on a feature/<ID>-<name> branch. This branch is "${branchOf(root)}".`);
  if (!isMerged(root, `specs/${feature}/spec.md`))
    deny(`specs/${feature}/spec.md is not approved: it must be merged to main, and unchanged since, before any code is written.`);
  const approval = planApproval(root, feature);
  if (!approval.ok) deny(`No test and no code before the plan and the test plan are approved on GitHub. ${approval.reason}.`);
}

if (agent === "test-writer" && !path.startsWith("tests/")) deny("The test writer may write only under tests/.");
if (agent === "playwright-test-healer" && !path.startsWith("tests/browser/")) deny("The healer may edit only tests/browser/.");

// A change to what an existing test expects goes to a person. This is a text heuristic: see the playbook for its limits.
if (path.startsWith("tests/") && agent !== "test-writer" && existsSync(resolve(root, path))) {
  const before = readFileSync(resolve(root, path), "utf8");
  let after = args.content ?? args.code ?? before;
  for (const e of args.edits ?? (args.old_string === undefined ? [] : [args]))
    after = e.replace_all ? after.split(e.old_string).join(e.new_string) : after.replace(e.old_string, () => e.new_string);
  if (assertions(before) !== assertions(after))
    answer("ask", `This edit to ${path} changes what a test expects, or switches a test off. A person must decide whether the test or the product is wrong.`);
}

/** Everything a test checks, with locators and layout left out: the matcher calls, and any skip. */
function assertions(source) {
  const found = [];
  for (const m of source.matchAll(/\.(?:not\.)?to[A-Z]\w*\(|\b(?:test|it|describe)(?:\.\w+)*\.(?:skip|fixme|only|fail|todo)\b|\bassert\w*(?:\.\w+)?\(/g)) {
    let end = m.index + m[0].length;
    if (m[0].endsWith("(")) for (let depth = 1; depth && end < source.length; end++) depth += { "(": 1, ")": -1 }[source[end]] ?? 0;
    found.push(source.slice(m.index, end).replace(/\s+/g, " "));
  }
  return found.join("\n");
}

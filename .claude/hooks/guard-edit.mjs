/** PreToolUse: decides whether a file may be written (or, for the test writer, read). Code only, no model. */
import { existsSync, readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { branchOf, FORBIDDEN, isMerged, parseBranch, PRODUCT, planApproved } from "../../scripts/flow.mjs";

const input = JSON.parse(readFileSync(0, "utf8"));
const root = process.env.CLAUDE_PROJECT_DIR ?? input.cwd;
const { tool_name: tool, tool_input: args, agent_type: agent = "" } = input;

function answer(permissionDecision, permissionDecisionReason) {
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision, permissionDecisionReason } }));
  process.exit(0);
}
const deny = (why) => answer("deny", why);

if (tool === "Bash") {
  // Matches running the approval, or a common way to write its files. A shell can write a file in many other ways,
  // so this stops an honest mistake, not a determined bypass. Naming the files in some text is fine.
  const runs = /(^|[\n;&|(]\s*)(\w+=\S+\s+)*(npm (run|run-script)|node)\s[^\n;&|]*approve[-:]test-plan/;
  const writes = /(>|(^|[\n;&|(]\s*)(tee|cp|mv|rm|touch|sed)\b)[^\n;&|]*(test-plan\.approved|\.gate\/)/;
  if (runs.test(args.command ?? "") || writes.test(args.command ?? ""))
    deny("The approval of the plan and the test plan, and the gate state, belong to a person. Ask them to run `npm run approve:test-plan` in their own terminal.");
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
if (/test-plan\.approved\.json$/i.test(path)) deny("Only a person can approve the plan and the test plan, with `npm run approve:test-plan`.");
if (kind === "chore") process.exit(0);
if (FORBIDDEN.some((f) => f.test(path)))
  deny(`${path} is a control file. A feature branch may not change it; use a chore/* branch with its own pull request.`);

if (PRODUCT.test(path)) {
  if (kind !== "feature") deny(`Product code changes only on a feature/<ID>-<name> branch. This branch is "${branchOf(root)}".`);
  if (!isMerged(root, `specs/${feature}/spec.md`))
    deny(`specs/${feature}/spec.md is not approved: it must be merged to main, and unchanged since, before any code is written.`);
  if (!planApproved(root, feature))
    deny(`specs/${feature}/plan.md and test-plan.md have no current approval. No test and no code before it. Ask a person to run \`npm run approve:test-plan\`.`);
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

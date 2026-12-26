/**
 * Operate, step "Propose", light path: one dependency bump per pull request. Code only, no model.
 *   node scripts/operate-fix.mjs list            prints the bumps to try, as JSON for a job matrix
 *   node scripts/operate-fix.mjs apply <name>    changes package.json and package-lock.json for one of them
 * The workflow then runs every check. Only a green bump becomes a pull request, and a person approves it.
 * A bump that breaks a check is not forced: it is reported, and the fix takes the full flow from a spec.
 */
import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { behind } from "./operate-detect.mjs";

/** "@types/node" -> "types-node". The branch is chore/bump-<slug>, which the flow reads as a chore branch. */
export const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const branch = (name) => `chore/bump-${slug(name)}`;

/** What to pass to `npm install`, keeping the way package.json pins this package: "^1.2.3" or exactly "1.2.3". */
export function installSpec(manifest, name, latest) {
  const range = manifest.dependencies?.[name] ?? manifest.devDependencies?.[name];
  if (range === undefined) throw new Error(`${name} is not a direct dependency in package.json.`);
  return /^\d/.test(range) ? [`${name}@${latest}`, "--save-exact"] : [`${name}@^${latest}`];
}

/** Direct dependencies a major version behind, except those that already have a bump branch waiting. */
export function candidates({ outdated, manifest, existingBranches = [] }) {
  const direct = { ...manifest.dependencies, ...manifest.devDependencies };
  return behind(outdated).major
    .filter((p) => p.name in direct && !existingBranches.includes(branch(p.name)))
    .map((p) => ({ name: p.name, current: p.current, latest: p.latest, branch: branch(p.name) }));
}

const sh = (command, args) => spawnSync(command, args, { encoding: "utf8", maxBuffer: 2 ** 26 });
const manifest = () => JSON.parse(readFileSync("package.json", "utf8"));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [action, name] = process.argv.slice(2);
  const outdated = JSON.parse(sh("npm", ["outdated", "--json"]).stdout || "{}");
  if (action === "list") {
    const heads = sh("git", ["ls-remote", "--heads", "origin", "chore/bump-*"]);
    if (heads.status !== 0) throw new Error("Could not read the branches on GitHub, so nothing was proposed.");
    const existingBranches = heads.stdout.split("\n").map((line) => line.split("refs/heads/")[1]).filter(Boolean);
    const list = candidates({ outdated, manifest: manifest(), existingBranches });
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `bumps=${JSON.stringify(list)}\n`);
    console.log(JSON.stringify(list, null, 2));
  } else if (action === "apply") {
    const target = candidates({ outdated, manifest: manifest() }).find((c) => c.name === name);
    if (!target) throw new Error(`${name} is not a direct dependency that is a major version behind.`);
    const run = spawnSync("npm", ["install", ...installSpec(manifest(), name, target.latest)], { stdio: "inherit" });
    process.exitCode = run.status ?? 1;
  } else {
    throw new Error("Usage: node scripts/operate-fix.mjs list | apply <name>");
  }
}

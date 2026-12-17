/** PostToolUse: lint and types right after an edit, so that a mistake is fixed while it is fresh. */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { relative } from "node:path";

const input = JSON.parse(readFileSync(0, "utf8"));
const root = process.env.CLAUDE_PROJECT_DIR ?? input.cwd;
const path = relative(root, input.tool_input.file_path ?? "");
if (!/^(src|public|tests|scripts)\/.*\.(ts|js|mjs)$/.test(path)) process.exit(0);

const bin = (name, ...args) => spawnSync(`node_modules/.bin/${name}`, args, { cwd: root, encoding: "utf8" });
const runs = [bin("eslint", path), ...(path.endsWith(".ts") ? [bin("tsc", "--noEmit")] : [])];
const failed = runs.filter((r) => r.status !== 0);
if (failed.length) {
  console.error(failed.map((r) => r.stdout + r.stderr).join("\n").slice(0, 4000));
  process.exit(2);
}

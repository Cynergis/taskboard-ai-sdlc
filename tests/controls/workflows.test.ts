import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

const DIR = resolve(import.meta.dirname, "../../.github/workflows");

describe("workflow files", () => {
  // GitHub rejects the whole file, and no check on a pull request shows it: the workflow just never runs.
  it("do not use the runner's values in a workflow's or a job's env, where GitHub does not know them", () => {
    const files = readdirSync(DIR).filter((f) => f.endsWith(".yml"));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const workflow = parse(readFileSync(join(DIR, file), "utf8"));
      const envs = [workflow.env, ...Object.values<{ env?: object }>(workflow.jobs).map((job) => job.env)];
      expect(JSON.stringify(envs), file).not.toMatch(/\$\{\{[^}]*\brunner\./);
    }
  });
});

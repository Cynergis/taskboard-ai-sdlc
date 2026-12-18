import { describe, expect, it } from "vitest";
// @ts-expect-error The script is plain JavaScript without type declarations.
import { behind, markdown, summarise, unstable, vulnerabilities } from "../../scripts/operate-detect.mjs";

const pass = (name: string) => ({ name, passed: true });
const fail = (name: string) => ({ name, passed: false });
const clean = { audit: { vulnerabilities: {} }, outdated: {}, runs: [[pass("a")], [pass("a")], [pass("a")]] };

describe("Operate: detect", () => {
  it("reports no breach when nothing is found", () => {
    const found = summarise(clean);
    expect(found.breached).toBe(false);
    expect(markdown(found)).toContain("No threshold is breached.");
  });

  it("counts a moderate vulnerability and ignores a low one", () => {
    const audit = { vulnerabilities: { left: { severity: "low" }, pad: { severity: "moderate", fixAvailable: true } } };
    expect(vulnerabilities(audit)).toEqual([{ name: "pad", severity: "moderate", fixAvailable: true }]);
    expect(summarise({ ...clean, audit }).breached).toBe(true);
  });

  it("separates a major version behind from a minor one", () => {
    const outdated = { eslint: { current: "9.39.5", latest: "10.0.1" }, tsx: { current: "4.23.16", latest: "4.24.0" } };
    expect(behind(outdated).major.map((p: { name: string }) => p.name)).toEqual(["eslint"]);
    expect(behind(outdated).minor.map((p: { name: string }) => p.name)).toEqual(["tsx"]);
    expect(summarise({ ...clean, outdated }).breached).toBe(true);
    expect(summarise({ ...clean, outdated: { tsx: outdated.tsx } }).breached).toBe(false);
  });

  it("calls a test flaky when it passes in some runs only", () => {
    const runs = [[pass("a"), pass("b"), fail("c")], [pass("a"), fail("b"), fail("c")], [pass("a"), pass("b"), fail("c")]];
    expect(unstable(runs)).toEqual({ failing: ["c"], flaky: [{ name: "b", passed: 2, runs: 3 }] });
    expect(summarise({ ...clean, runs }).breached).toBe(true);
  });

  it("counts a test that is missing from a run as failed in that run", () => {
    expect(unstable([[pass("a")], [], [pass("a")]]).flaky).toEqual([{ name: "a", passed: 2, runs: 3 }]);
  });

  it("writes names as code, so that a title cannot add markup to the issue", () => {
    const runs = [[fail("x ` @someone [link](http://example.test)")]];
    expect(markdown(summarise({ ...clean, runs }))).toContain("- `x ' @someone [link](http://example.test)`");
  });
});

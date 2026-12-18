import { describe, expect, it } from "vitest";
// @ts-expect-error The script is plain JavaScript without type declarations.
import { branch, candidates, installSpec, slug } from "../../scripts/operate-fix.mjs";
// @ts-expect-error The script is plain JavaScript without type declarations.
import { parseBranch } from "../../scripts/flow.mjs";

const manifest = {
  dependencies: { fastify: "^5.12.10" },
  devDependencies: { "@playwright/test": "1.64.0", "@types/node": "^24.19.5", typescript: "^5.9.3" },
};
const outdated = {
  "@types/node": { current: "24.19.5", latest: "26.6.12" },
  typescript: { current: "5.9.3", latest: "7.1.2" },
  fastify: { current: "5.12.10", latest: "5.13.0" },
  "left-pad": { current: "1.0.0", latest: "2.0.0" },
};

describe("Operate: light path", () => {
  it("names a branch that the flow reads as a chore branch", () => {
    expect(slug("@types/node")).toBe("types-node");
    expect(parseBranch(branch("@types/node"))).toEqual({ kind: "chore", feature: "bump-types-node" });
  });

  it("proposes direct dependencies a major version behind, and nothing else", () => {
    expect(candidates({ outdated, manifest }).map((c: { name: string }) => c.name)).toEqual(["@types/node", "typescript"]);
  });

  it("does not propose a bump that already has a branch waiting", () => {
    const list = candidates({ outdated, manifest, existingBranches: ["chore/bump-typescript"] });
    expect(list).toEqual([{ name: "@types/node", current: "24.19.5", latest: "26.6.12", branch: "chore/bump-types-node" }]);
  });

  it("keeps the way package.json pins the package", () => {
    expect(installSpec(manifest, "typescript", "7.1.2")).toEqual(["typescript@^7.1.2"]);
    expect(installSpec(manifest, "@playwright/test", "2.0.0")).toEqual(["@playwright/test@2.0.0", "--save-exact"]);
    expect(() => installSpec(manifest, "left-pad", "2.0.0")).toThrow("not a direct dependency");
  });
});

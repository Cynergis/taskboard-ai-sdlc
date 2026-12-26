import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** A stand-in for the gh command: it answers from files, so a test decides what GitHub says. */
export function fakeGitHub() {
  const dir = mkdtempSync(join(tmpdir(), "controls-gh-"));
  const set = (name: string, value: unknown) => writeFileSync(join(dir, name), JSON.stringify(value));
  writeFileSync(
    join(dir, "gh"),
    `#!/bin/sh
[ "$(cat "${dir}/down")" = "true" ] && { echo "error connecting to api.github.com" >&2; exit 1; }
case "$*" in
  "pr view "*) cat "${dir}/pr";;
  *"/reviews") printf '[%s]' "$(cat "${dir}/reviews")";;
  *"/timeline") printf '[%s]' "$(cat "${dir}/timeline")";;
  *) echo "unexpected call: $*" >&2; exit 2;;
esac
`,
  );
  chmodSync(join(dir, "gh"), 0o755);
  set("pr", { number: 9, author: { login: "author" }, state: "OPEN", isDraft: true });
  set("reviews", []);
  set("timeline", []);
  set("down", false);
  let id = 100;
  return {
    /** Put this folder first on PATH. */
    dir,
    /** A review as GitHub lists it: by a collaborator who is not the author, unless told otherwise. */
    review: (commit_id: string, state = "APPROVED", login = "reviewer", author_association = "COLLABORATOR") =>
      ({ id: id++, state, commit_id, user: { login }, author_association }),
    /** A dismissal in the timeline: it names a commit when a push did it, and none when a person did. */
    dismissal: (review: { id: number }, byPush: boolean) => ({
      event: "review_dismissed",
      dismissed_review: { state: "dismissed", review_id: review.id, dismissal_message: null, ...(byPush ? { dismissal_commit_id: "abc" } : {}) },
    }),
    /** The pull request as GitHub describes it: OPEN, CLOSED or MERGED, and a draft or ready for review. */
    pr: (state: string, isDraft: boolean) => set("pr", { number: 9, author: { login: "author" }, state, isDraft }),
    reviews: (list: object[]) => set("reviews", list),
    timeline: (list: object[]) => set("timeline", list),
    down: (isDown: boolean) => set("down", isDown),
  };
}

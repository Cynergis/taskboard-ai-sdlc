/** Fails when a test is skipped, marked fixme or focused: a skipped test proves nothing. */
import { readFileSync } from "node:fs";
import { testFiles } from "./flow.mjs";

const found = testFiles(process.cwd()).flatMap((file) =>
  readFileSync(file, "utf8").split("\n").flatMap((line, i) =>
    /\b(test|it|describe)(\.\w+)*\.(skip|fixme|only|todo)\b/.test(line) ? [`${file}:${i + 1}: ${line.trim()}`] : []));
for (const f of found) console.error(`SKIPPED TEST ${f}`);
process.exitCode = found.length ? 1 : 0;

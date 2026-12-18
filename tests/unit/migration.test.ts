import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDb } from "../../src/db.ts";
import { TaskStore } from "../../src/tasks.ts";

// The schema as it was before duplicate detection, written out here on purpose.
const OLD_SCHEMA = `
CREATE TABLE lists (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
CREATE TABLE tasks (
  id INTEGER PRIMARY KEY,
  list_id INTEGER NOT NULL REFERENCES lists(id),
  title TEXT NOT NULL,
  owner TEXT,
  due_date TEXT,
  created_at TEXT NOT NULL,
  completed_at TEXT
);
`;

const T0 = new Date("2026-01-01T09:00:00.000Z").getTime();
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const iso = (ms: number) => new Date(ms).toISOString();

describe("a database created before duplicate detection", () => {
  let dir: string;
  let path: string;
  let old: DatabaseSync;

  const addList = (id: number, name: string) =>
    old.prepare("INSERT INTO lists (id, name) VALUES (?, ?)").run(id, name);
  const addTask = (
    id: number,
    listId: number,
    title: string,
    createdAt: string,
    owner: string | null = null,
    dueDate: string | null = null,
    completedAt: string | null = null,
  ) =>
    old
      .prepare(
        "INSERT INTO tasks (id, list_id, title, owner, due_date, created_at, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
      .run(id, listId, title, owner, dueDate, createdAt, completedAt);
  const finishOld = () => old.close();

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "taskboard-migration-"));
    path = join(dir, "old.db");
    old = new DatabaseSync(path);
    old.exec("PRAGMA foreign_keys = ON");
    old.exec(OLD_SCHEMA);
  });

  afterEach(() => {
    try {
      old.close();
    } catch {
      // already closed
    }
    rmSync(dir, { recursive: true, force: true });
  });

  it("R9.1 keeps every list and task unchanged and flags none", () => {
    addList(1, "Home");
    addList(2, "Work");
    addTask(1, 1, "Buy milk", iso(T0), "Ana", "2027-01-15");
    addTask(2, 1, "Buy milk", iso(T0 + HOUR));
    addTask(3, 1, "Water the plants", iso(T0), null, null, iso(T0 + 2 * HOUR));
    addTask(4, 2, "Send the report", iso(T0 + 3 * HOUR), "Sam", "2027-02-01");
    finishOld();

    const db = openDb(path);
    const store = new TaskStore(db, () => new Date(T0 + DAY));

    expect(store.lists().map((l) => ({ id: l.id, name: l.name }))).toEqual([
      { id: 1, name: "Home" },
      { id: 2, name: "Work" },
    ]);
    const home = store.tasks(1);
    const work = store.tasks(2);
    expect(home).toHaveLength(3);
    expect(work).toHaveLength(1);
    const byId = (id: number) => [...home, ...work].find((t) => t.id === id);
    expect(byId(1)).toMatchObject({
      title: "Buy milk",
      owner: "Ana",
      dueDate: "2027-01-15",
      createdAt: iso(T0),
      completedAt: null,
      duplicateOf: null,
    });
    expect(byId(2)).toMatchObject({
      title: "Buy milk",
      owner: null,
      dueDate: null,
      createdAt: iso(T0 + HOUR),
      completedAt: null,
      duplicateOf: null,
    });
    expect(byId(3)).toMatchObject({
      title: "Water the plants",
      completedAt: iso(T0 + 2 * HOUR),
      duplicateOf: null,
    });
    expect(byId(4)).toMatchObject({
      title: "Send the report",
      owner: "Sam",
      dueDate: "2027-02-01",
      createdAt: iso(T0 + 3 * HOUR),
      completedAt: null,
      duplicateOf: null,
    });
    db.close();
  });

  it("R9.2 flags a new task against an old open task inside the window", () => {
    addList(1, "Home");
    addTask(1, 1, "Buy milk", iso(T0));
    finishOld();

    const db = openDb(path);
    const store = new TaskStore(db, () => new Date(T0 + DAY));
    const task = store.createTask(1, { title: "Buy milk" });
    expect(task.duplicateOf).toBe(1);
    expect(store.tasks(1).find((t) => t.id === task.id)?.duplicateOf).toBe(1);
    db.close();
  });

  it("R9.2 applies the window to an old task 1 millisecond too old", () => {
    addList(1, "Home");
    addTask(1, 1, "Buy milk", iso(T0));
    finishOld();

    const db = openDb(path);
    const store = new TaskStore(db, () => new Date(T0 + 720 * HOUR + 1));
    const task = store.createTask(1, { title: "Buy milk" });
    expect(task.duplicateOf).toBeNull();
    expect(store.tasks(1).find((t) => t.id === task.id)?.duplicateOf).toBeNull();
    db.close();
  });

  it("R9.2 flags against an old task exactly 720 hours old", () => {
    addList(1, "Home");
    addTask(1, 1, "Buy milk", iso(T0));
    finishOld();

    const db = openDb(path);
    const store = new TaskStore(db, () => new Date(T0 + 720 * HOUR));
    expect(store.createTask(1, { title: "Buy milk" }).duplicateOf).toBe(1);
    db.close();
  });

  it("R9.3 completes and creates tasks, also after a second open", () => {
    addList(1, "Home");
    addTask(1, 1, "Buy bread", iso(T0));
    finishOld();

    let clock = T0 + HOUR;
    const first = openDb(path);
    const store1 = new TaskStore(first, () => new Date(clock));
    expect(store1.completeTask(1)?.completedAt).toBe(iso(clock));
    clock += HOUR;
    const milk = store1.createTask(1, { title: "Buy milk" });
    expect(milk.duplicateOf).toBeNull();
    first.close();

    clock += HOUR;
    const second = openDb(path);
    const store2 = new TaskStore(second, () => new Date(clock));
    expect(store2.tasks(1)).toHaveLength(2);
    expect(store2.completeTask(milk.id)?.completedAt).toBe(iso(clock));
    clock += HOUR;
    const eggs = store2.createTask(1, { title: "Buy eggs" });
    expect(eggs.duplicateOf).toBeNull();

    const all = store2.tasks(1);
    expect(all).toHaveLength(3);
    expect(all.find((t) => t.id === 1)?.completedAt).toBe(iso(T0 + HOUR));
    expect(all.find((t) => t.id === milk.id)?.completedAt).not.toBeNull();
    expect(all.find((t) => t.id === eggs.id)?.completedAt).toBeNull();
    second.close();
  });

  it("R9.3 opens an old file while another process is part-way through the same upgrade", async () => {
    addList(1, "Home");
    addTask(1, 1, "Buy bread", iso(T0));
    finishOld();

    // A real second process: adds the column inside a transaction, says "ready",
    // commits 300 ms later and says "committed <epoch ms>".
    const childSource = `
      const { DatabaseSync } = require("node:sqlite");
      const db = new DatabaseSync(process.argv[1]);
      db.exec("BEGIN IMMEDIATE");
      db.exec("ALTER TABLE tasks ADD COLUMN duplicate_of INTEGER");
      process.stdout.write("ready\\n");
      setTimeout(() => {
        const at = Date.now();
        db.exec("COMMIT");
        db.close();
        process.stdout.write("committed " + at + "\\n");
      }, 300);
    `;
    const child = spawn(process.execPath, ["-e", childSource, path], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    let err = "";
    child.stderr.on("data", (d) => {
      err += String(d);
    });
    const exited = new Promise<number | null>((resolve) => child.on("close", resolve));
    const ready = new Promise<void>((resolve, reject) => {
      child.stdout.on("data", (d) => {
        out += String(d);
        if (out.includes("ready\n")) resolve();
      });
      child.on("close", () => reject(new Error(`child ended before it held its transaction: ${err}`)));
    });

    try {
      await ready;
      expect(out).not.toContain("committed");

      const db = openDb(path);
      const returnedAt = Date.now();
      const store = new TaskStore(db, () => new Date(T0 + HOUR));
      const milk = store.createTask(1, { title: "Buy milk" });
      expect(milk.duplicateOf).toBeNull();
      expect(store.tasks(1).find((t) => t.id === milk.id)?.duplicateOf).toBeNull();
      expect(store.tasks(1)).toHaveLength(2);
      db.close();

      expect(await exited).toBe(0);
      const match = /committed (\d+)/.exec(out);
      expect(match, `child output: ${out} ${err}`).not.toBeNull();
      // openDb returned only after the other process had committed.
      expect(returnedAt).toBeGreaterThanOrEqual(Number(match?.[1]));

      const check = new DatabaseSync(path);
      const columns = check.prepare("PRAGMA table_info(tasks)").all() as { name: string }[];
      check.close();
      expect(columns.filter((c) => c.name === "duplicate_of")).toHaveLength(1);
    } finally {
      child.kill();
    }
  }, 20_000);
});

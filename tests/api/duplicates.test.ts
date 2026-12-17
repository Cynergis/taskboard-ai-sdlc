import type { FastifyInstance } from "fastify";
import { beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.ts";
import { openDb } from "../../src/db.ts";
import { TaskStore } from "../../src/tasks.ts";

describe("Duplicate detection API", () => {
  let now: Date;
  let app: FastifyInstance;
  let home: string;
  let work: string;

  type Body = { id: number; title: string; duplicateOf: number | null; completedAt: string | null };

  const post = async (url: string, payload: Record<string, unknown>) =>
    app.inject({ method: "POST", url, payload });
  const add = async (title: string, url = home) => {
    const res = await post(url, { title });
    expect(res.statusCode).toBe(201);
    return res.json<Body>();
  };
  const list = async (url = home) => (await app.inject({ url })).json<Body[]>();
  const complete = (id: number) => app.inject({ method: "POST", url: `/api/tasks/${id}/complete` });

  beforeEach(() => {
    now = new Date("2026-01-01T09:00:00.000Z");
    const store = new TaskStore(openDb(), () => now);
    home = `/api/lists/${store.createList("Home").id}/tasks`;
    work = `/api/lists/${store.createList("Work").id}/tasks`;
    app = buildApp(store);
  });

  it("R1.1 saves a matching task with 201 and flags it", async () => {
    const a = await add("Buy milk");
    now = new Date(now.getTime() + 3_600_000);
    const res = await post(home, { title: "Buy milk" });
    expect(res.statusCode).toBe(201);
    expect(res.json().duplicateOf).toBe(a.id);
    const tasks = await list();
    expect(tasks.map((t) => t.id)).toEqual([a.id, res.json().id]);
    expect(tasks[0]?.duplicateOf).toBeNull();
    expect(tasks[1]?.duplicateOf).toBe(a.id);
  });

  it("R1.3 does not flag a task whose match is in another list", async () => {
    await add("Buy milk");
    const res = await post(work, { title: "Buy milk" });
    expect(res.statusCode).toBe(201);
    expect(res.json().duplicateOf).toBeNull();
    expect((await list(work))[0]?.duplicateOf).toBeNull();
  });

  it("R2.3 flags a padded title and saves it trimmed, with its own case and inner space", async () => {
    const a = await add("Buy milk");
    const res = await post(home, { title: "  buy  \tmilk  " });
    expect(res.statusCode).toBe(201);
    expect(res.json().duplicateOf).toBe(a.id);
    expect(res.json().title).toBe("buy  \tmilk");
    const tasks = await list();
    expect(tasks[1]?.title).toBe("buy  \tmilk");
    expect(tasks[1]?.duplicateOf).toBe(a.id);
  });

  it("R6.1 returns duplicateOf on creation and in the list", async () => {
    const a = await add("Buy milk");
    const b = await add("Buy milk");
    expect(b.duplicateOf).toBe(a.id);
    const listed = (await list()).find((t) => t.id === b.id);
    expect(listed?.duplicateOf).toBe(a.id);
  });

  it("R6.2 returns duplicateOf as null on creation, in the list and on completion", async () => {
    const created = await post(home, { title: "Buy milk" });
    const listed = await app.inject({ url: home });
    const [first] = listed.json<Body[]>();
    const done = await complete(created.json().id);
    for (const body of [created.json(), first, done.json()]) {
      expect(body).toHaveProperty("duplicateOf");
      expect(body.duplicateOf).toBeNull();
    }
  });

  it("R6.2 returns duplicateOf as null on the earlier task of a flagged one", async () => {
    await add("Buy milk");
    await add("Buy milk");
    const [a] = await list();
    expect(a).toHaveProperty("duplicateOf");
    expect(a?.duplicateOf).toBeNull();
  });

  it("R6.3 returns null on completion of a flagged task whose earlier task is open", async () => {
    const a = await add("Buy milk");
    const b = await add("Buy milk");
    expect(b.duplicateOf).toBe(a.id);
    const done = await complete(b.id);
    expect(done.statusCode).toBe(200);
    expect(done.json().completedAt).not.toBeNull();
    expect(done.json().duplicateOf).toBeNull();
    const tasks = await list();
    expect(tasks.find((t) => t.id === b.id)?.duplicateOf).toBeNull();
    expect(tasks.find((t) => t.id === a.id)?.duplicateOf).toBeNull();
  });

  it("R5.1 returns null on the flagged task after the earlier task is completed", async () => {
    const a = await add("Buy milk");
    const b = await add("Buy milk");
    expect(b.duplicateOf).toBe(a.id);
    expect((await complete(a.id)).statusCode).toBe(200);
    const listed = (await list()).find((t) => t.id === b.id);
    expect(listed?.completedAt).toBeNull();
    expect(listed?.duplicateOf).toBeNull();
  });

  it("R6.4 ignores a duplicateOf sent with the ID of a real open task", async () => {
    const x = await add("Buy bread");
    const res = await post(home, { title: "Buy milk", duplicateOf: x.id });
    expect(res.statusCode).toBe(201);
    expect(res.json().duplicateOf).toBeNull();
    const listed = (await list()).find((t) => t.id === res.json().id);
    expect(listed?.duplicateOf).toBeNull();
  });

  it("R6.4 ignores a duplicateOf sent with an unknown ID", async () => {
    const res = await post(home, { title: "Buy milk", duplicateOf: 999 });
    expect(res.statusCode).toBe(201);
    expect(res.json().duplicateOf).toBeNull();
    expect((await list())[0]?.duplicateOf).toBeNull();
  });
});

import type { FastifyInstance } from "fastify";
import { beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.ts";
import { openDb } from "../../src/db.ts";
import { TaskStore } from "../../src/tasks.ts";

describe("Reopen task API", () => {
  let now: Date;
  let app: FastifyInstance;
  let home: string;
  let work: string;

  type Body = {
    id: number;
    listId: number;
    title: string;
    owner: string | null;
    dueDate: string | null;
    createdAt: string;
    completedAt: string | null;
    duplicateOf: number | null;
  };

  /** Moves the clock forward by one hour, so that no two steps share a time. */
  const tick = () => {
    now = new Date(now.getTime() + 3_600_000);
  };
  const add = async (title: string, url = home, extra: { owner?: string; dueDate?: string } = {}) => {
    const res = await app.inject({ method: "POST", url, payload: { title, ...extra } });
    expect(res.statusCode).toBe(201);
    return res.json<Body>();
  };
  const list = async (url = home) => (await app.inject({ url })).json<Body[]>();
  const listed = async (id: number, url = home) => (await list(url)).find((t) => t.id === id);
  const complete = async (id: number) => {
    const res = await app.inject({ method: "POST", url: `/api/tasks/${id}/complete` });
    expect(res.statusCode).toBe(200);
    return res.json<Body>();
  };
  const reopen = (id: number | string) =>
    app.inject({ method: "POST", url: `/api/tasks/${id}/reopen` });

  beforeEach(() => {
    now = new Date("2026-01-01T09:00:00.000Z");
    const store = new TaskStore(openDb(), () => now);
    home = `/api/lists/${store.createList("Home").id}/tasks`;
    work = `/api/lists/${store.createList("Work").id}/tasks`;
    app = buildApp(store);
  });

  it("R1.1 returns 200 and the completed task with completedAt null", async () => {
    const a = await add("Call the bank");
    tick();
    expect((await complete(a.id)).completedAt).not.toBeNull();
    tick();
    const res = await reopen(a.id);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toStrictEqual({ ...a, completedAt: null });
    expect(await listed(a.id)).toStrictEqual({ ...a, completedAt: null });
  });

  it("R1.2 lists a reopened task as open with the fields it had before", async () => {
    const a = await add("Call the bank", home, { owner: "Ana", dueDate: "2027-01-15" });
    expect(a).toMatchObject({
      owner: "Ana",
      dueDate: "2027-01-15",
      createdAt: "2026-01-01T09:00:00.000Z",
    });
    tick();
    await complete(a.id);
    tick();
    expect((await reopen(a.id)).statusCode).toBe(200);
    const after = await listed(a.id);
    expect(after).toBeDefined();
    expect(after?.completedAt).toBeNull();
    expect(after).toMatchObject({
      id: a.id,
      listId: a.listId,
      title: a.title,
      owner: a.owner,
      dueDate: a.dueDate,
      createdAt: a.createdAt,
    });
  });

  it("R1.3 records the second completion time when a reopened task is completed again", async () => {
    const a = await add("Call the bank");
    tick();
    expect((await complete(a.id)).completedAt).toBe("2026-01-01T10:00:00.000Z");
    tick();
    expect((await reopen(a.id)).statusCode).toBe(200);
    tick();
    expect((await complete(a.id)).completedAt).toBe("2026-01-01T12:00:00.000Z");
    expect((await listed(a.id))?.completedAt).toBe("2026-01-01T12:00:00.000Z");
  });

  it("R1.4 keeps the order of the list and changes no other task", async () => {
    const a = await add("Task A");
    tick();
    const b = await add("Task B");
    tick();
    const c = await add("Task C");
    tick();
    const d = await add("Task D", work);
    tick();
    await complete(b.id);
    tick();
    await complete(d.id);
    const homeBefore = await list();
    const workBefore = await list(work);
    expect(homeBefore.map((t) => t.id)).toEqual([a.id, b.id, c.id]);
    expect(workBefore[0]?.completedAt).not.toBeNull();

    tick();
    expect((await reopen(b.id)).statusCode).toBe(200);
    const homeAfter = await list();
    expect(homeAfter.map((t) => t.id)).toEqual([a.id, b.id, c.id]);
    expect(homeAfter[0]).toStrictEqual(homeBefore[0]);
    expect(homeAfter[1]).toStrictEqual({ ...homeBefore[1], completedAt: null });
    expect(homeAfter[2]).toStrictEqual(homeBefore[2]);
    expect(await list(work)).toStrictEqual(workBefore);
  });

  it("R2.1 returns an open task unchanged with 200", async () => {
    const a = await add("Call the bank");
    tick();
    const res = await reopen(a.id);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toStrictEqual(a);
    expect(await list()).toStrictEqual([a]);
    expect(a.completedAt).toBeNull();
  });

  it("R2.1 answers a second reopen with the same task as the first", async () => {
    const a = await add("Call the bank");
    tick();
    await complete(a.id);
    tick();
    const first = await reopen(a.id);
    expect(first.statusCode).toBe(200);
    tick();
    const second = await reopen(a.id);
    expect(second.statusCode).toBe(200);
    expect(second.json()).toStrictEqual(first.json());
    expect(second.json().completedAt).toBeNull();
    expect(await list()).toStrictEqual([first.json()]);
  });

  it("R2.2 answers 404 with Task not found for an unknown ID", async () => {
    const res = await reopen(999999);
    expect(res.statusCode).toBe(404);
    expect(res.json()).toStrictEqual({ error: "Task not found" });
  });

  it("R2.3 answers 400 for an ID that is not a number and changes no task", async () => {
    const a = await add("Call the bank");
    tick();
    await add("Buy bread");
    tick();
    await complete(a.id);
    const before = await list();
    expect(before[0]?.completedAt).not.toBeNull();
    tick();
    const res = await reopen("abc");
    expect(res.statusCode).toBe(400);
    expect(await list()).toStrictEqual(before);
  });

  it("R3.1 returns the earlier task's ID as duplicateOf when the flagged task is reopened", async () => {
    const a = await add("Buy milk");
    tick();
    const b = await add("Buy milk");
    expect(b.duplicateOf).toBe(a.id);
    tick();
    expect((await complete(b.id)).duplicateOf).toBeNull();
    tick();
    const res = await reopen(b.id);
    expect(res.statusCode).toBe(200);
    expect(res.json().completedAt).toBeNull();
    expect(res.json().duplicateOf).toBe(a.id);
    expect((await listed(b.id))?.duplicateOf).toBe(a.id);
  });
});

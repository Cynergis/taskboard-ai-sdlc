import type { FastifyInstance } from "fastify";
import { beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.ts";
import { openDb } from "../../src/db.ts";
import { TaskStore } from "../../src/tasks.ts";

describe("Tasks API", () => {
  let app: FastifyInstance;
  let url: string;

  beforeEach(() => {
    const store = new TaskStore(openDb());
    url = `/api/lists/${store.createList("Home").id}/tasks`;
    app = buildApp(store);
  });

  it("creates a task and returns it in the list", async () => {
    const created = await app.inject({ method: "POST", url, payload: { title: "  Buy milk " } });
    expect(created.statusCode).toBe(201);
    expect(created.json().title).toBe("Buy milk");
    expect((await app.inject({ url })).json()).toEqual([created.json()]);
  });

  it.each([{}, { title: "   " }, { title: "x", dueDate: "tomorrow" }])(
    "rejects the invalid body %j",
    async (payload) => {
      expect((await app.inject({ method: "POST", url, payload })).statusCode).toBe(400);
      expect((await app.inject({ url })).json()).toEqual([]);
    },
  );

  it("completes a task", async () => {
    const { id } = (await app.inject({ method: "POST", url, payload: { title: "x" } })).json();
    const done = await app.inject({ method: "POST", url: `/api/tasks/${id}/complete` });
    expect(done.json().completedAt).not.toBeNull();
  });

  it("answers 404 for an unknown list or task", async () => {
    expect((await app.inject({ url: "/api/lists/99/tasks" })).statusCode).toBe(404);
    const done = await app.inject({ method: "POST", url: "/api/tasks/99/complete" });
    expect(done.statusCode).toBe(404);
  });
});

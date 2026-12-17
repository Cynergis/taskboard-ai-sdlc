import { beforeEach, describe, expect, it } from "vitest";
import { openDb } from "../../src/db.ts";
import { TaskStore } from "../../src/tasks.ts";

describe("TaskStore", () => {
  let now: Date;
  let store: TaskStore;
  let listId: number;

  beforeEach(() => {
    now = new Date("2026-01-01T09:00:00.000Z");
    store = new TaskStore(openDb(), () => now);
    listId = store.createList("Home").id;
  });

  it("creates an open task stamped with the current time", () => {
    const task = store.createTask(listId, { title: "Buy milk", owner: "Ana" });
    expect(task).toMatchObject({
      title: "Buy milk",
      owner: "Ana",
      dueDate: null,
      createdAt: "2026-01-01T09:00:00.000Z",
      completedAt: null,
    });
  });

  it("lists only the tasks of the requested list", () => {
    const other = store.createList("Work").id;
    store.createTask(listId, { title: "Buy milk" });
    store.createTask(other, { title: "Send the report" });
    expect(store.tasks(listId).map((t) => t.title)).toEqual(["Buy milk"]);
  });

  it("keeps the first completion time when a task is completed twice", () => {
    const { id } = store.createTask(listId, { title: "Buy milk" });
    store.completeTask(id);
    now = new Date("2026-01-02T09:00:00.000Z");
    expect(store.completeTask(id)?.completedAt).toBe("2026-01-01T09:00:00.000Z");
  });
});

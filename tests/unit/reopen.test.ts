import { beforeEach, describe, expect, it } from "vitest";
import { openDb } from "../../src/db.ts";
import { TaskStore } from "../../src/tasks.ts";

describe("reopening and the duplicate flag", () => {
  let now: Date;
  let store: TaskStore;
  let listId: number;

  /** Moves the clock forward by one hour, so that no two steps share a time. */
  const tick = () => {
    now = new Date(now.getTime() + 3_600_000);
  };
  const create = (title: string) => {
    tick();
    return store.createTask(listId, { title });
  };
  const complete = (id: number) => {
    tick();
    return store.completeTask(id);
  };
  const reopen = (id: number) => {
    tick();
    return store.reopenTask(id);
  };
  const stored = (id: number) => store.tasks(listId).find((t) => t.id === id);

  beforeEach(() => {
    now = new Date("2026-01-01T09:00:00.000Z");
    store = new TaskStore(openDb(), () => now);
    listId = store.createList("Home").id;
  });

  it("R3.1 flags a reopened flagged task again while its earlier task is open", () => {
    const a = create("Buy milk");
    const b = create("Buy milk");
    expect(b.duplicateOf).toBe(a.id);
    complete(b.id);
    expect(stored(b.id)?.duplicateOf).toBeNull();
    const reopened = reopen(b.id);
    expect(reopened).toMatchObject({ completedAt: null, duplicateOf: a.id });
    expect(stored(b.id)).toMatchObject({ completedAt: null, duplicateOf: a.id });
  });

  it("R3.2 flags the flagged task again when its earlier task is reopened", () => {
    const a = create("Buy milk");
    const b = create("Buy milk");
    expect(b.duplicateOf).toBe(a.id);
    complete(a.id);
    expect(stored(b.id)?.duplicateOf).toBeNull();
    reopen(a.id);
    expect(stored(b.id)).toMatchObject({ completedAt: null, duplicateOf: a.id });
    expect(stored(a.id)).toMatchObject({ completedAt: null, duplicateOf: null });
  });

  it("R3.2 flags every open task that points to the reopened earlier task", () => {
    const a = create("Buy milk");
    const b = create("Buy milk");
    const c = create("Buy milk");
    expect(b.duplicateOf).toBe(a.id);
    expect(c.duplicateOf).toBe(a.id);
    complete(a.id);
    expect(stored(b.id)?.duplicateOf).toBeNull();
    expect(stored(c.id)?.duplicateOf).toBeNull();
    reopen(a.id);
    expect(stored(b.id)?.duplicateOf).toBe(a.id);
    expect(stored(c.id)?.duplicateOf).toBe(a.id);
  });

  it("R3.3 does not flag a reopened task whose earlier task is still completed", () => {
    const a = create("Buy milk");
    const b = create("Buy milk");
    expect(b.duplicateOf).toBe(a.id);
    complete(a.id);
    complete(b.id);
    const reopened = reopen(b.id);
    expect(reopened).toMatchObject({ completedAt: null, duplicateOf: null });
    expect(stored(b.id)).toMatchObject({ completedAt: null, duplicateOf: null });
    expect(stored(a.id)?.completedAt).toEqual(expect.any(String));
  });

  it("R3.4 creates no flag when reopening a task that was never flagged", () => {
    const a = create("Buy milk");
    complete(a.id);
    const b = create("Buy milk");
    expect(b.duplicateOf).toBeNull();
    const reopened = reopen(a.id);
    expect(reopened).toMatchObject({ completedAt: null, duplicateOf: null });
    expect(stored(a.id)).toMatchObject({ completedAt: null, duplicateOf: null });
    expect(stored(b.id)).toMatchObject({ completedAt: null, duplicateOf: null });
  });
});

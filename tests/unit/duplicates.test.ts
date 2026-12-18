import { beforeEach, describe, expect, it } from "vitest";
import { openDb } from "../../src/db.ts";
import { TaskStore } from "../../src/tasks.ts";

const T0 = new Date("2026-01-01T09:00:00.000Z").getTime();
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const WINDOW = 720 * HOUR;

describe("duplicate detection", () => {
  let now: Date;
  let store: TaskStore;
  let listId: number;

  const at = (ms: number) => {
    now = new Date(ms);
  };
  const create = (
    ms: number,
    title: string,
    extra: { owner?: string; dueDate?: string } = {},
    list = listId,
  ) => {
    at(ms);
    return store.createTask(list, { title, ...extra });
  };
  const complete = (ms: number, id: number) => {
    at(ms);
    return store.completeTask(id);
  };
  const stored = (id: number, list = listId) => store.tasks(list).find((t) => t.id === id);

  /** Creates the task and checks the returned value and the stored one agree. */
  const flagOf = (ms: number, title: string, list = listId) => {
    const task = create(ms, title, {}, list);
    expect(task.duplicateOf).not.toBeUndefined();
    expect(stored(task.id, list)?.duplicateOf).toBe(task.duplicateOf);
    return task.duplicateOf;
  };

  beforeEach(() => {
    now = new Date(T0);
    store = new TaskStore(openDb(), () => now);
    listId = store.createList("Home").id;
  });

  describe("R1: saved and flagged", () => {
    it("R1.2 does not flag a task in an empty list", () => {
      expect(flagOf(T0, "Buy milk")).toBeNull();
    });

    it("R1.2 does not flag a task when the list holds only other titles", () => {
      create(T0, "Buy bread");
      expect(flagOf(T0 + HOUR, "Buy milk")).toBeNull();
    });

    it("R1.3 does not flag a task whose match is in another list", () => {
      const work = store.createList("Work").id;
      const a = create(T0, "Buy milk");
      expect(flagOf(T0 + HOUR, "Buy milk", work)).toBeNull();
      expect(stored(a.id)?.duplicateOf).toBeNull();
    });

    it("R1.4 does not flag a task when the only match is completed", () => {
      const a = create(T0, "Buy milk");
      complete(T0 + HOUR, a.id);
      expect(flagOf(T0 + 2 * HOUR, "Buy milk")).toBeNull();
    });

    it("R1.5 flags a task although owner and due date differ", () => {
      const a = create(T0, "Send the report", { owner: "Ana", dueDate: "2027-01-15" });
      const b = create(T0 + HOUR, "Send the report", { owner: "Sam", dueDate: "2027-02-01" });
      expect(b.duplicateOf).toBe(a.id);
      expect(stored(b.id)).toMatchObject({
        duplicateOf: a.id,
        owner: "Sam",
        dueDate: "2027-02-01",
      });
    });

    it("R1.5 flags a task when the earlier one has no owner and no due date", () => {
      const a = create(T0, "Send the report");
      expect(flagOf(T0 + HOUR, "Send the report")).toBe(a.id);
      const b = create(T0 + 2 * HOUR, "Send the report", { owner: "Sam", dueDate: "2027-02-01" });
      expect(b.duplicateOf).toBe(a.id);
    });
  });

  describe("R2: same title", () => {
    it("R2.1 flags a title that differs only in case, and saves it as typed", () => {
      const a = create(T0, "Buy milk");
      const b = create(T0 + HOUR, "BUY Milk");
      expect(b.duplicateOf).toBe(a.id);
      expect(stored(b.id)).toMatchObject({ title: "BUY Milk", duplicateOf: a.id });
    });

    it("R2.2 flags accented letters that differ only in case", () => {
      const a = create(T0, "\u00c9t\u00e9 \u00e0 Paris");
      const b = create(T0 + HOUR, "\u00c9T\u00c9 \u00c0 PARIS");
      expect(b.duplicateOf).toBe(a.id);
      expect(stored(b.id)).toMatchObject({
        title: "\u00c9T\u00c9 \u00c0 PARIS",
        duplicateOf: a.id,
      });
    });

    it("R2.3 flags a title with a doubled space and a tab inside, and saves it as typed", () => {
      const a = create(T0, "Buy milk");
      const b = create(T0 + HOUR, "buy  \tmilk");
      expect(b.duplicateOf).toBe(a.id);
      expect(stored(b.id)).toMatchObject({ title: "buy  \tmilk", duplicateOf: a.id });
    });

    it("R2.3 flags a title with a line break inside", () => {
      const a = create(T0, "Buy milk");
      expect(flagOf(T0 + HOUR, "Buy\nmilk")).toBe(a.id);
    });

    it("R2.3 applies the white space rule to the earlier title too", () => {
      const a = create(T0, "Buy  milk");
      expect(flagOf(T0 + HOUR, "Buy milk")).toBe(a.id);
    });

    it("R2.3 treats a non-breaking space as white space", () => {
      const a = create(T0, "Buy milk");
      expect(flagOf(T0 + HOUR, "Buy\u00a0milk")).toBe(a.id);
    });

    it("R2.4 does not flag a title with added punctuation", () => {
      create(T0, "Buy milk");
      expect(flagOf(T0 + HOUR, "Buy milk.")).toBeNull();
    });

    it("R2.5 does not flag a title that lacks the accent", () => {
      create(T0, "Caf\u00e9");
      expect(flagOf(T0 + HOUR, "Cafe")).toBeNull();
    });

    it("R2.5 does not flag a title that adds the accent", () => {
      create(T0, "Cafe");
      expect(flagOf(T0 + HOUR, "Caf\u00e9")).toBeNull();
    });

    it("R2.6 does not flag a title with the space between words removed", () => {
      create(T0, "Buy milk");
      expect(flagOf(T0 + HOUR, "Buymilk")).toBeNull();
    });

    it("R2.7 flags a decomposed accent against a single character, saved as typed", () => {
      const a = create(T0, "Caf\u00e9");
      const b = create(T0 + HOUR, "Cafe\u0301");
      expect(b.duplicateOf).toBe(a.id);
      expect(stored(b.id)).toMatchObject({ title: "Cafe\u0301", duplicateOf: a.id });
    });

    it("R2.7 flags a single character against a decomposed accent", () => {
      const a = create(T0, "Cafe\u0301");
      expect(flagOf(T0 + HOUR, "Caf\u00e9")).toBe(a.id);
    });

    it("R2.7 flags when case and encoding both differ", () => {
      const a = create(T0, "CAF\u00c9");
      expect(flagOf(T0 + HOUR, "cafe\u0301")).toBe(a.id);
    });

    it("R2.1 does not treat the German sharp s as SS", () => {
      create(T0, "Stra\u00dfe");
      expect(flagOf(T0 + HOUR, "STRASSE")).toBeNull();
    });
  });

  describe("R3: the 30-day window", () => {
    it("R3.1 flags a task created exactly 720 hours later", () => {
      const a = create(T0, "Buy milk");
      expect(flagOf(T0 + WINDOW, "Buy milk")).toBe(a.id);
    });

    it("R3.1 flags a task created 1 millisecond before the window closes", () => {
      const a = create(T0, "Buy milk");
      expect(flagOf(T0 + WINDOW - 1, "Buy milk")).toBe(a.id);
    });

    it("R3.2 does not flag a task created 30 days and 1 millisecond later", () => {
      create(T0, "Buy milk");
      expect(flagOf(T0 + WINDOW + 1, "Buy milk")).toBeNull();
    });

    it("R3.3 does not flag a task created 31 days later", () => {
      create(T0, "Buy milk");
      expect(flagOf(T0 + 31 * DAY, "Buy milk")).toBeNull();
    });

    it("R3.4 flags a task created at the same millisecond", () => {
      const a = create(T0, "Buy milk");
      expect(flagOf(T0, "Buy milk")).toBe(a.id);
    });
  });

  describe("R4: the link points to the oldest match", () => {
    it("R4.1 links to the first of two matches", () => {
      const a = create(T0, "Buy milk");
      create(T0 + HOUR, "Buy milk");
      expect(flagOf(T0 + 2 * HOUR, "Buy milk")).toBe(a.id);
    });

    it("R4.1 links to the one created first when two share a millisecond", () => {
      const a = create(T0, "Buy milk");
      create(T0, "Buy milk");
      expect(flagOf(T0, "Buy milk")).toBe(a.id);
    });

    it("R4.2 links to the oldest match that is exactly 30 days old", () => {
      const a = create(T0, "Buy milk");
      create(T0 + 20 * DAY, "Buy milk");
      expect(flagOf(T0 + WINDOW, "Buy milk")).toBe(a.id);
    });

    it("R4.3 skips an oldest task that is 1 millisecond outside the window", () => {
      create(T0, "Buy milk");
      const b = create(T0 + 20 * DAY + 1, "Buy milk");
      expect(flagOf(T0 + WINDOW + 1, "Buy milk")).toBe(b.id);
    });

    it("R4.4 skips a completed oldest task", () => {
      const a = create(T0, "Buy milk");
      const b = create(T0 + HOUR, "Buy milk");
      complete(T0 + 2 * HOUR, a.id);
      expect(flagOf(T0 + 3 * HOUR, "Buy milk")).toBe(b.id);
    });

    it("R4.1 links to the oldest match even when a newer match is flagged", () => {
      const a = create(T0, "Buy milk");
      const b = create(T0 + HOUR, "BUY MILK");
      expect(b.duplicateOf).toBe(a.id);
      expect(flagOf(T0 + 2 * HOUR, "buy milk")).toBe(a.id);
    });

    it("R4.4 lets a flagged task be a match once its own earlier task is completed", () => {
      const a = create(T0, "Buy milk");
      const b = create(T0 + HOUR, "Buy milk");
      expect(b.duplicateOf).toBe(a.id);
      complete(T0 + 2 * HOUR, a.id);
      expect(stored(b.id)?.duplicateOf).toBeNull();
      expect(flagOf(T0 + 3 * HOUR, "Buy milk")).toBe(b.id);
    });
  });

  describe("R5: the flag lasts only while both tasks are open", () => {
    it("R5.1 clears the flag when the earlier task is completed", () => {
      const a = create(T0, "Buy milk");
      const b = create(T0 + HOUR, "Buy milk");
      expect(b.duplicateOf).toBe(a.id);
      expect(complete(T0 + 2 * HOUR, a.id)?.duplicateOf).toBeNull();
      expect(stored(b.id)).toMatchObject({ completedAt: null, duplicateOf: null });
    });

    it("R5.2 clears the flag when the flagged task is completed", () => {
      const a = create(T0, "Buy milk");
      const b = create(T0 + HOUR, "Buy milk");
      expect(b.duplicateOf).toBe(a.id);
      expect(complete(T0 + 2 * HOUR, b.id)?.duplicateOf).toBeNull();
      expect(stored(b.id)?.duplicateOf).toBeNull();
      expect(stored(a.id)?.duplicateOf).toBeNull();
    });

    it("R5.3 clears both flags when their common earlier task is completed", () => {
      const a = create(T0, "Buy milk");
      const b = create(T0 + HOUR, "Buy milk");
      const c = create(T0 + 2 * HOUR, "Buy milk");
      expect(b.duplicateOf).toBe(a.id);
      expect(c.duplicateOf).toBe(a.id);
      complete(T0 + 3 * HOUR, a.id);
      expect(stored(b.id)?.duplicateOf).toBeNull();
      expect(stored(c.id)?.duplicateOf).toBeNull();
      expect(stored(c.id)?.duplicateOf).not.toBe(b.id);
    });

    it("R5.4 keeps the flag when the clock moves 31 days on", () => {
      const a = create(T0, "Buy milk");
      const b = create(T0 + HOUR, "Buy milk");
      at(T0 + 31 * DAY);
      expect(stored(b.id)?.duplicateOf).toBe(a.id);
    });

    it("R5.4 keeps the flag after a later write 31 days on", () => {
      const a = create(T0, "Buy milk");
      const b = create(T0 + HOUR, "Buy milk");
      create(T0 + 31 * DAY, "Buy bread");
      expect(stored(b.id)?.duplicateOf).toBe(a.id);
    });
  });
});

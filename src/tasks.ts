import type { Db } from "./db.ts";

export interface List {
  id: number;
  name: string;
}

export interface Task {
  id: number;
  listId: number;
  title: string;
  owner: string | null;
  dueDate: string | null;
  createdAt: string;
  completedAt: string | null;
  duplicateOf: number | null;
}

export interface NewTask {
  title: string;
  owner?: string | null;
  dueDate?: string | null;
}

const TASK_COLUMNS = `id, list_id AS listId, title, owner, due_date AS dueDate,
  created_at AS createdAt, completed_at AS completedAt,
  CASE WHEN completed_at IS NULL THEN
    (SELECT e.id FROM tasks e WHERE e.id = tasks.duplicate_of AND e.completed_at IS NULL)
  END AS duplicateOf`;

/** 30 days, exactly 720 hours. */
export const DUPLICATE_WINDOW_MS = 720 * 60 * 60 * 1000;

/** The form of a title used to compare it: trimmed, inner white space as one space,
 *  lower case, and one Unicode encoding (NFC). It is normalised again after lower casing, because
 *  some letters have a single-character form only in lower case, such as "j" with a caron. */
export function titleKey(title: string): string {
  return title.trim().replace(/\s+/g, " ").normalize("NFC").toLowerCase().normalize("NFC");
}

/** All reads and writes of lists and tasks. `now` is passed in so tests can control time. */
export class TaskStore {
  constructor(
    private readonly db: Db,
    private readonly now: () => Date = () => new Date(),
  ) {}

  lists(): List[] {
    return this.db.prepare("SELECT id, name FROM lists ORDER BY id").all() as unknown as List[];
  }

  list(id: number): List | undefined {
    return this.db.prepare("SELECT id, name FROM lists WHERE id = ?").get(id) as List | undefined;
  }

  createList(name: string): List {
    const { lastInsertRowid } = this.db.prepare("INSERT INTO lists (name) VALUES (?)").run(name);
    return { id: Number(lastInsertRowid), name };
  }

  tasks(listId: number): Task[] {
    return this.db
      .prepare(`SELECT ${TASK_COLUMNS} FROM tasks WHERE list_id = ? ORDER BY id`)
      .all(listId) as unknown as Task[];
  }

  task(id: number): Task | undefined {
    return this.db.prepare(`SELECT ${TASK_COLUMNS} FROM tasks WHERE id = ?`).get(id) as
      | Task
      | undefined;
  }

  createTask(listId: number, input: NewTask): Task {
    const now = this.now();
    const duplicateOf = this.findEarlier(listId, input.title, now);
    const { lastInsertRowid } = this.db
      .prepare(
        `INSERT INTO tasks (list_id, title, owner, due_date, created_at, duplicate_of)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        listId,
        input.title,
        input.owner ?? null,
        input.dueDate ?? null,
        now.toISOString(),
        duplicateOf,
      );
    return this.task(Number(lastInsertRowid))!;
  }

  /** The ID of the oldest open task in the list with the same title, created at most
   *  30 days before `now`, or null. */
  private findEarlier(listId: number, title: string, now: Date): number | null {
    const cutoff = new Date(now.getTime() - DUPLICATE_WINDOW_MS).toISOString();
    const candidates = this.db
      .prepare(
        `SELECT id, title FROM tasks WHERE list_id = ? AND completed_at IS NULL AND created_at >= ?
         ORDER BY created_at, id`,
      )
      .all(listId, cutoff) as { id: number; title: string }[];
    const key = titleKey(title);
    return candidates.find((c) => titleKey(c.title) === key)?.id ?? null;
  }

  /** Completing a task twice keeps the first completion time. */
  completeTask(id: number): Task | undefined {
    this.db
      .prepare("UPDATE tasks SET completed_at = ? WHERE id = ? AND completed_at IS NULL")
      .run(this.now().toISOString(), id);
    return this.task(id);
  }

  /** Reopening clears the completion time and nothing else. An open task stays as it is. */
  reopenTask(id: number): Task | undefined {
    this.db.prepare("UPDATE tasks SET completed_at = NULL WHERE id = ?").run(id);
    return this.task(id);
  }
}

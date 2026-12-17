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
}

export interface NewTask {
  title: string;
  owner?: string | null;
  dueDate?: string | null;
}

const TASK_COLUMNS = `id, list_id AS listId, title, owner, due_date AS dueDate,
  created_at AS createdAt, completed_at AS completedAt`;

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
    const { lastInsertRowid } = this.db
      .prepare(
        "INSERT INTO tasks (list_id, title, owner, due_date, created_at) VALUES (?, ?, ?, ?, ?)",
      )
      .run(listId, input.title, input.owner ?? null, input.dueDate ?? null, this.now().toISOString());
    return this.task(Number(lastInsertRowid))!;
  }

  /** Completing a task twice keeps the first completion time. */
  completeTask(id: number): Task | undefined {
    this.db
      .prepare("UPDATE tasks SET completed_at = ? WHERE id = ? AND completed_at IS NULL")
      .run(this.now().toISOString(), id);
    return this.task(id);
  }
}

import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

export type Db = DatabaseSync;

// The first version's tables. Later columns, such as tasks.duplicate_of, are added by migrate().
const SCHEMA = `
CREATE TABLE IF NOT EXISTS lists (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY,
  list_id INTEGER NOT NULL REFERENCES lists(id),
  title TEXT NOT NULL,
  owner TEXT,
  due_date TEXT,
  created_at TEXT NOT NULL,
  completed_at TEXT
);
`;

/** Opens the database and creates the tables if they are missing. */
export function openDb(path = ":memory:"): Db {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA);
  migrate(db);
  return db;
}

/** Adds the columns that later versions need. Safe to run on every open. */
function migrate(db: Db): void {
  const columns = db.prepare("PRAGMA table_info(tasks)").all() as { name: string }[];
  if (!columns.some((c) => c.name === "duplicate_of")) {
    db.exec("ALTER TABLE tasks ADD COLUMN duplicate_of INTEGER REFERENCES tasks(id)");
  }
}

/** Recreates the database with known data. Deletes whatever was in TASKBOARD_DB. */
import { rmSync } from "node:fs";
import { openDb } from "../src/db.ts";
import { TaskStore } from "../src/tasks.ts";

const path = process.env.TASKBOARD_DB;
if (!path) throw new Error("Set TASKBOARD_DB, so that the seed never wipes your own taskboard.db");
for (const suffix of ["", "-wal", "-shm"]) rmSync(path + suffix, { force: true });

const db = openDb(path);
const DAY = 24 * 60 * 60 * 1000;
const at = (daysAgo: number) => new TaskStore(db, () => new Date(Date.now() - daysAgo * DAY));

const home = at(0).createList("Home");
const work = at(0).createList("Work");

at(5).createTask(home.id, { title: "Buy milk", owner: "Ana" });
at(31).createTask(home.id, { title: "Clean the gutters", owner: "Sam" });
at(3).createTask(work.id, { title: "Send the report", owner: "Ana", dueDate: "2027-01-15" });
const done = at(4).createTask(home.id, { title: "Water the plants" });
at(1).completeTask(done.id);

console.log(`Seeded ${path}`);

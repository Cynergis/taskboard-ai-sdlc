import { buildApp } from "./app.ts";
import { openDb } from "./db.ts";
import { TaskStore } from "./tasks.ts";

const port = Number(process.env.PORT ?? 3000);
const store = new TaskStore(openDb(process.env.TASKBOARD_DB ?? "taskboard.db"));
if (store.lists().length === 0) store.createList("Inbox");

await buildApp(store).listen({ port, host: "127.0.0.1" });
console.log(`Taskboard is running on http://127.0.0.1:${port}`);

import { readFileSync } from "node:fs";
import Fastify, { type FastifyInstance } from "fastify";
import type { TaskStore } from "./tasks.ts";

const PAGES: Record<string, [file: string, type: string]> = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/style.css": ["style.css", "text/css; charset=utf-8"],
};

const idParams = {
  type: "object",
  properties: { id: { type: "integer", minimum: 1 } },
  required: ["id"],
} as const;

export function buildApp(store: TaskStore): FastifyInstance {
  const app = Fastify();

  for (const [url, [file, type]] of Object.entries(PAGES)) {
    const path = new URL(`../public/${file}`, import.meta.url);
    app.get(url, (_req, reply) => reply.type(type).send(readFileSync(path, "utf8")));
  }

  app.get("/api/lists", () => store.lists());

  app.get<{ Params: { id: number } }>(
    "/api/lists/:id/tasks",
    { schema: { params: idParams } },
    (req, reply) => {
      if (!store.list(req.params.id)) return reply.code(404).send({ error: "List not found" });
      return store.tasks(req.params.id);
    },
  );

  app.post<{
    Params: { id: number };
    Body: { title: string; owner?: string | null; dueDate?: string | null };
  }>(
    "/api/lists/:id/tasks",
    {
      schema: {
        params: idParams,
        body: {
          type: "object",
          required: ["title"],
          properties: {
            title: { type: "string", maxLength: 200 },
            owner: { type: ["string", "null"], maxLength: 100 },
            dueDate: { anyOf: [{ type: "string", format: "date" }, { type: "null" }] },
          },
        },
      },
    },
    (req, reply) => {
      const title = req.body.title.trim();
      if (!title) return reply.code(400).send({ error: "Title is required" });
      if (!store.list(req.params.id)) return reply.code(404).send({ error: "List not found" });
      return reply.code(201).send(store.createTask(req.params.id, { ...req.body, title }));
    },
  );

  app.post<{ Params: { id: number } }>(
    "/api/tasks/:id/complete",
    { schema: { params: idParams } },
    (req, reply) => {
      const task = store.completeTask(req.params.id);
      return task ?? reply.code(404).send({ error: "Task not found" });
    },
  );

  app.post<{ Params: { id: number } }>(
    "/api/tasks/:id/reopen",
    { schema: { params: idParams } },
    (req, reply) => {
      const task = store.reopenTask(req.params.id);
      return task ?? reply.code(404).send({ error: "Task not found" });
    },
  );

  return app;
}

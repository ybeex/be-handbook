import type { BackendTemplate } from "./backendPlaygroundTemplates";

export const BACKEND_STACK_TEMPLATES: Record<string, BackendTemplate> = {
  tasks_api: {
    label: "Task API — Fastify + Drizzle + PostgreSQL",
    description: "Multi-file starter workspace with a browser-side teaching runtime",
    files: [
      {
        id: "manifest",
        name: "package",
        ext: "json",
        content: `{
  "name": "fastify-drizzle-postgres-lab",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/server.ts",
    "db:generate": "drizzle-kit generate",
    "db:migrate": "drizzle-kit migrate",
    "db:studio": "drizzle-kit studio",
    "test": "vitest run"
  },
  "dependencies": {
    "fastify": "^5.2.0",
    "drizzle-orm": "^0.39.0",
    "pg": "^8.13.0",
    "dotenv": "^16.4.7"
  },
  "devDependencies": {
    "@types/node": "^22.0.0",
    "drizzle-kit": "^0.30.0",
    "tsx": "^4.19.0",
    "typescript": "^5.7.0",
    "vitest": "^3.0.0"
  }
}`,
      },
      {
        id: "schema",
        name: "schema",
        ext: "ts",
        content: `// src/db/schema.ts
import { pgTable, serial, text, boolean, timestamp } from "drizzle-orm/pg-core";

export const tasks = pgTable("tasks", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  completed: boolean("completed").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Task = typeof tasks.$inferSelect;
export type NewTask = typeof tasks.$inferInsert;
`,
      },
      {
        id: "db",
        name: "db",
        ext: "ts",
        content: `// src/db/index.ts
import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema.js";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
});

export const db = drizzle(pool, { schema });

export async function closeDatabase() {
  await pool.end();
}
`,
      },
      {
        id: "routes",
        name: "tasks",
        ext: "ts",
        content: `// src/routes/tasks.ts
import type { FastifyPluginAsync } from "fastify";
import { and, desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { tasks } from "../db/schema.js";

const taskRoutes: FastifyPluginAsync = async (app) => {
  app.get("/", async () => {
    const rows = await db.select().from(tasks).orderBy(desc(tasks.createdAt));
    return { data: rows };
  });

  app.post<{ Body: { title: string } }>("/", {
    schema: {
      body: {
        type: "object",
        additionalProperties: false,
        required: ["title"],
        properties: { title: { type: "string", minLength: 1, maxLength: 200 } },
      },
    },
  }, async (request, reply) => {
    const title = request.body.title.trim();
    if (!title) return reply.code(400).send({ error: "Title is required" });

    const [task] = await db.insert(tasks).values({ title }).returning();
    return reply.code(201).send({ data: task });
  });

  app.patch<{ Params: { id: string }; Body: { completed: boolean } }>("/:id", async (request, reply) => {
    const id = Number(request.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return reply.code(400).send({ error: "Invalid task id" });
    }

    const [task] = await db.update(tasks)
      .set({ completed: request.body.completed })
      .where(eq(tasks.id, id))
      .returning();

    if (!task) return reply.code(404).send({ error: "Task not found" });
    return { data: task };
  });
};

export default taskRoutes;
`,
      },
      {
        id: "app",
        name: "app",
        ext: "ts",
        content: `// src/app.ts
import Fastify from "fastify";
import taskRoutes from "./routes/tasks.js";

export function buildApp() {
  const app = Fastify({ logger: true });

  app.get("/health", async () => ({ status: "ok" }));
  app.register(taskRoutes, { prefix: "/api/tasks" });

  app.setErrorHandler((error, request, reply) => {
    request.log.error({ err: error }, "Request failed");
    if (error.validation) {
      return reply.code(400).send({ error: "Invalid request" });
    }
    return reply.code(500).send({ error: "Internal server error" });
  });

  return app;
}
`,
      },
      {
        id: "server",
        name: "server",
        ext: "ts",
        content: `// src/server.ts
import { buildApp } from "./app.js";
import { closeDatabase } from "./db/index.js";

const app = buildApp();

try {
  await app.listen({ port: Number(process.env.PORT ?? 3000), host: "0.0.0.0" });
} catch (error) {
  app.log.error(error);
  await app.close();
  process.exit(1);
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    await app.close();
    await closeDatabase();
    process.exit(0);
  });
}
`,
      },
      {
        id: "migration",
        name: "drizzle.config",
        ext: "ts",
        content: `// drizzle.config.ts
import "dotenv/config";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
  strict: true,
  verbose: true,
});
`,
      },
      {
        id: "env",
        name: ".env.example",
        ext: "md",
        content: `# Copy to .env in a real Node.js workspace.
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/handbook_lab
PORT=3000

# Never commit real credentials. Use a secret manager in deployed environments.
`,
      },
      {
        id: "demo",
        name: "interactive-lab",
        ext: "js",
        content: `// Browser teaching runtime: a small Fastify + Drizzle-style request lab.
const rows = [];
let nextId = 1;

const db = {
  insertTask(title) {
    const row = { id: nextId++, title, completed: false, createdAt: new Date().toISOString() };
    rows.push(row);
    return row;
  },
  listTasks() { return [...rows].sort((a, b) => b.id - a.id); },
  completeTask(id) {
    const row = rows.find(task => task.id === Number(id));
    if (row) row.completed = true;
    return row;
  }
};

const app = {
  routes: [],
  route(method, path, handler) { this.routes.push({ method, path, handler }); },
  async inject({ method, url, payload }) {
    const route = this.routes.find(item => item.method === method && item.path === url);
    if (!route) return { statusCode: 404, json: () => ({ error: "Route not found" }) };
    const reply = {
      statusCode: 200,
      code(status) { this.statusCode = status; return this; },
      send(body) { this.body = body; return this; }
    };
    const body = await route.handler({ body: payload ?? {} }, reply);
    return { statusCode: reply.statusCode, json: () => reply.body ?? body };
  }
};

// Route handlers mirror the real Fastify routes in src/routes/tasks.ts.
app.route("GET", "/api/tasks", async () => ({ data: db.listTasks() }));
app.route("POST", "/api/tasks", async request => {
  const title = String(request.body.title ?? "").trim();
  if (!title) return { error: "Title is required" };
  return { data: db.insertTask(title) };
});
app.route("PATCH", "/api/tasks/complete", async request => {
  const task = db.completeTask(request.body.id);
  return task ? { data: task } : { error: "Task not found" };
});

async function request(method, url, payload) {
  const response = await app.inject({ method, url, payload });
  console.log(method + " " + url + " → " + response.statusCode);
  console.log(response.json());
  return response;
}

(async () => {
  function renderTaskTable() {
    const root = document.getElementById("results");
    if (!root) return;
    root.replaceChildren();
    const table = document.createElement("table");
    table.style.cssText = "width:100%;border-collapse:collapse;font-size:12px";
    const headers = ["ID", "TITLE", "COMPLETED", "CREATED"];
    const head = document.createElement("tr");
    headers.forEach(label => {
      const cell = document.createElement("th");
      cell.textContent = label;
      cell.style.cssText = "text-align:left;padding:9px;color:#9090b8;border-bottom:1px solid #25253b";
      head.appendChild(cell);
    });
    table.appendChild(head);
    db.listTasks().forEach(task => {
      const row = document.createElement("tr");
      [task.id, task.title, task.completed ? "Yes" : "No", task.createdAt].forEach(value => {
        const cell = document.createElement("td");
        cell.textContent = String(value);
        cell.style.cssText = "padding:9px;color:#cdd6f4;border-bottom:1px solid #1e1e35";
        row.appendChild(cell);
      });
      table.appendChild(row);
    });
    root.appendChild(table);
  }

  console.log("Fastify route injection + Drizzle-style repository demo");
  await request("GET", "/api/tasks");
  await request("POST", "/api/tasks", { title: "Learn Fastify route plugins" });
  await request("POST", "/api/tasks", { title: "Model data with Drizzle" });
  await request("PATCH", "/api/tasks/complete", { id: 1 });
  await request("GET", "/api/tasks");
  renderTaskTable();
  console.info("Teaching runtime only: this is an in-memory simulation, not a live PostgreSQL connection.");
})();`,
      },
      {
        id: "sql",
        name: "explore",
        ext: "sql",
        content: `-- PostgreSQL: inspect the table after running Drizzle migrations.
SELECT id, title, completed, created_at
FROM tasks
ORDER BY created_at DESC;

-- A useful index for a common filter + sort pattern:
CREATE INDEX tasks_completed_created_idx
ON tasks (completed, created_at DESC);

-- Always inspect the plan with representative data:
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, title
FROM tasks
WHERE completed = false
ORDER BY created_at DESC
LIMIT 20;
`,
      },
    ],
  },
};

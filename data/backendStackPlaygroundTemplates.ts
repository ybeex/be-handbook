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

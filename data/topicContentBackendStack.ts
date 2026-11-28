import type { TopicContent } from "./contentTypes";

export const TOPIC_CONTENT_BACKEND_STACK: Record<string, TopicContent> = {
  "postgresql-application-development": {
    slug: "postgresql-application-development",
    playground: true,
    title: "PostgreSQL for Application Development",
    tagline: "Build durable relational schemas and understand how PostgreSQL executes your application's queries",
    sections: [
      { type: "text", heading: "The database is an integrity boundary", content: "PostgreSQL is a relational database: data lives in tables, relationships are expressed with keys, and constraints protect invariants. Application validation improves feedback, but the database must still reject invalid writes from scripts, background jobs, and other services. This lesson uses a task-management domain." },
      { type: "code", heading: "Design tables and constraints", language: "sql", label: "schema.sql", code: `CREATE TABLE users (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tasks (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 200),
  completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX tasks_owner_created_idx
  ON tasks (owner_id, created_at DESC);` },
      { type: "text", heading: "Choose types deliberately", content: "Use primary keys to identify rows and foreign keys to enforce relationships. NOT NULL, UNIQUE, CHECK, and DEFAULT constraints encode rules close to the data. Use timestamptz for real-world instants, integer/bigint for counts and identifiers, and numeric for exact decimal quantities such as money. Avoid storing money in floating-point columns." },
      { type: "code", heading: "Parameterized queries", language: "sql", label: "queries.sql", code: `SELECT id, title, completed
FROM tasks
WHERE owner_id = $1
ORDER BY created_at DESC, id DESC
LIMIT $2;

UPDATE tasks
SET completed = true
WHERE id = $1 AND owner_id = $2
RETURNING id, title, completed;` },
      { type: "callout", calloutType: "danger", heading: "Never concatenate untrusted input into SQL", content: "Use parameterized queries. String concatenation can turn user input into executable SQL and create SQL injection vulnerabilities. Parameters protect values; dynamic identifiers such as table or column names need a strict allowlist." },
      { type: "text", heading: "Transactions and concurrency", content: "A transaction groups multiple statements into one atomic unit. If any required step fails, roll back the whole operation. PostgreSQL defaults to READ COMMITTED isolation; concurrent workflows may still need row locks, unique constraints, optimistic concurrency, or SERIALIZABLE transactions with retry handling. Keep transactions short and do not call remote services while holding database locks." },
      { type: "code", heading: "Atomic balance transfer pattern", language: "sql", label: "transfer.sql", code: `BEGIN;

UPDATE accounts
SET balance = balance - 50
WHERE id = 1 AND balance >= 50;

-- Application checks that exactly one row was updated.
UPDATE accounts
SET balance = balance + 50
WHERE id = 2;

COMMIT;
-- If a precondition or statement fails, ROLLBACK.` },
      { type: "text", heading: "Indexes and query plans", content: "An index is an additional data structure that can speed up matching reads, at the cost of disk space and slower writes. A composite index should reflect common filter and sort patterns. Use EXPLAIN (ANALYZE, BUFFERS) to inspect actual execution rather than assuming an index will be used. A sequential scan can be the correct plan for small tables or queries returning a large fraction of rows." },
      { type: "code", heading: "Inspect a real query", language: "sql", label: "explain.sql", code: `EXPLAIN (ANALYZE, BUFFERS)
SELECT id, title
FROM tasks
WHERE owner_id = 42
ORDER BY created_at DESC
LIMIT 20;` },
      { type: "text", heading: "Pagination", content: "Offset pagination is simple but becomes expensive at large offsets and can shift while rows are inserted. For large feeds, use keyset pagination: fetch rows after the last seen (created_at, id) pair, with a deterministic tie-breaker and a matching index. Always parameterize cursor values." },
      { type: "checklist", heading: "Competency checklist", items: ["Design tables with primary and foreign keys", "Choose appropriate column types and constraints", "Write safe parameterized CRUD queries", "Explain transaction commit and rollback", "Understand common concurrency anomalies", "Use EXPLAIN ANALYZE to inspect query plans", "Create indexes based on measured query patterns", "Implement stable cursor pagination", "Use least-privilege roles and protect connection credentials"] }
    ],
    quiz: [
      { question: "Where should the rule 'every task must belong to an existing user' be enforced?", options: ["Only in the UI", "Only in an API handler", "With a database foreign key and useful application validation", "In a comment"], correctIndex: 2, explanation: "A foreign key protects referential integrity regardless of which process writes to the database." },
      { question: "What is the trade-off of an index?", options: ["All writes become faster", "Reads matching its key may become faster, but storage and write costs increase", "Constraints are no longer needed", "Every query is guaranteed to use it"], correctIndex: 1, explanation: "Indexes consume resources and the planner chooses a plan based on estimated cost." },
      { question: "Why use a transaction for a multi-step transfer?", options: ["To shorten SQL", "To make related changes commit or roll back as one unit", "To eliminate all locks", "To bypass constraints"], correctIndex: 1, explanation: "Transactions provide atomicity; concurrency controls may also be needed to protect balances." }
    ]
  },
  "fastify": {
    slug: "fastify",
    playground: true,
    title: "Fastify: Production API Development",
    tagline: "Build typed, validated, testable HTTP services with Fastify",
    sections: [
      { type: "text", heading: "Fastify's role", content: "Fastify is a Node.js HTTP framework focused on low overhead, schema-based validation and serialization, and an extensible plugin system. It handles the HTTP boundary; application services should own business rules, and repositories should own persistence. It is not an ORM or database." },
      { type: "steps", heading: "Project setup", steps: [
        { title: "Initialize the project", detail: "Run npm init -y and install fastify. Add typescript, tsx, and @types/node as development dependencies." },
        { title: "Use strict TypeScript", detail: "Configure strict: true, an ES2022 target, and NodeNext module and moduleResolution settings. Keep source code in src/." },
        { title: "Separate app construction from startup", detail: "Export buildApp() so tests can construct the server without opening a port. Keep listen() in a small server entry point." }
      ]},
      { type: "code", heading: "Build the application", language: "typescript", label: "src/app.ts", code: `import Fastify from "fastify";

export function buildApp() {
  const app = Fastify({ logger: true });

  app.get("/health", async () => ({ status: "ok" }));

  app.post<{ Body: { title: string } }>("/tasks", {
    schema: {
      body: {
        type: "object",
        additionalProperties: false,
        required: ["title"],
        properties: {
          title: { type: "string", minLength: 1, maxLength: 200 }
        }
      },
      response: {
        201: {
          type: "object",
          required: ["id", "title"],
          properties: {
            id: { type: "string" },
            title: { type: "string" }
          }
        }
      }
    }
  }, async (request, reply) => {
    const task = { id: crypto.randomUUID(), title: request.body.title.trim() };
    return reply.code(201).send(task);
  });

  return app;
}` },
      { type: "text", heading: "Runtime schemas are essential", content: "TypeScript types are erased at runtime. They do not validate JSON arriving over the network. Define schemas for params, query strings, headers, and request bodies. Response schemas also help serialize output and avoid accidentally returning internal fields. Reject unexpected properties where appropriate and perform domain validation in the service layer." },
      { type: "text", heading: "Plugins and encapsulation", content: "Fastify plugins establish encapsulated contexts. Decorations and hooks registered inside a plugin are visible within that context and its descendants, not automatically across the whole application. Use plugins to group routes and infrastructure such as authentication or database access. Register dependencies before routes that consume them, and avoid turning the server instance into an unbounded global service locator." },
      { type: "code", heading: "Register a route plugin", language: "typescript", label: "src/routes/tasks.ts", code: `import type { FastifyPluginAsync } from "fastify";

const tasksRoutes: FastifyPluginAsync = async (app) => {
  app.get("/", async () => ({ data: [] }));
};

export default tasksRoutes;

// In buildApp():
// app.register(tasksRoutes, { prefix: "/api/tasks" });` },
      { type: "text", heading: "Hooks and request lifecycle", content: "Hooks run at specific points in request processing. onRequest is early in the lifecycle; preValidation and preHandler are useful for validation-adjacent work and authorization; onSend can modify a response; onResponse runs after it has been sent. Choose the narrowest hook that fits. Do not put slow synchronous work in hooks, and handle asynchronous failures." },
      { type: "code", heading: "Centralized error handling", language: "typescript", label: "error-handler.ts", code: `app.setErrorHandler((error, request, reply) => {
  request.log.error({ err: error }, "Request failed");

  if (error.validation) {
    return reply.code(400).send({
      error: "Bad Request",
      message: "The request did not match the required schema"
    });
  }

  return reply.code(500).send({
    error: "Internal Server Error",
    message: "An unexpected error occurred"
  });
});` },
      { type: "callout", calloutType: "warning", heading: "Do not leak internals", content: "Log diagnostic details on the server, but do not send stack traces, SQL text, credentials, or raw internal exception messages to clients. Map known domain errors to deliberate HTTP statuses and keep unexpected errors generic." },
      { type: "text", heading: "Testing with inject()", content: "Fastify's inject() sends a request through the application's request lifecycle without opening a network port. Export an app factory, create a fresh app per test, assert status and response payload, then close the app. Use a dedicated test database for integration tests and clean up test data." },
      { type: "code", heading: "A route test", language: "typescript", label: "src/app.test.ts", code: `import { describe, it, expect } from "vitest";
import { buildApp } from "./app.js";

describe("health endpoint", () => {
  it("returns an OK response", async () => {
    const app = buildApp();
    const response = await app.inject({ method: "GET", url: "/health" });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ok" });

    await app.close();
  });
});` },
      { type: "checklist", heading: "Competency checklist", items: ["Separate app construction from server startup", "Validate requests with runtime schemas", "Define response schemas", "Understand plugin encapsulation", "Use hooks deliberately", "Return safe and consistent errors", "Use structured logs and request IDs", "Test routes with inject()", "Close database and other resources during shutdown"] }
    ],
    quiz: [
      { question: "Why are TypeScript request types insufficient for validating incoming JSON?", options: ["Fastify ignores TypeScript", "Types are erased at runtime and do not validate untrusted input", "JSON cannot contain strings", "Only a database can validate data"], correctIndex: 1, explanation: "Static types help at compile time. Runtime schemas validate actual incoming requests." },
      { question: "What does Fastify encapsulation provide?", options: ["All decorations become global", "Plugin-scoped contexts whose decorations and hooks apply to descendants", "A browser runtime", "Automatic database migrations"], correctIndex: 1, explanation: "Encapsulation gives plugins predictable boundaries and limits accidental coupling." },
      { question: "What is inject() useful for?", options: ["Deploying an API", "Testing routes in-process without opening a port", "Creating SQL indexes", "Encrypting cookies"], correctIndex: 1, explanation: "inject() exercises Fastify's request handling directly and is useful for fast route tests." }
    ]
  },
  "drizzle-orm": {
    slug: "drizzle-orm",
    playground: true,
    title: "Drizzle ORM with PostgreSQL",
    tagline: "A type-safe, SQL-first data-access layer with explicit migrations",
    sections: [
      { type: "text", heading: "Drizzle does not replace SQL knowledge", content: "Drizzle ORM provides TypeScript schema definitions and a SQL-like query API. It infers useful types and helps compose queries, but PostgreSQL still owns persistence, constraints, indexes, and transaction semantics. You must understand the SQL being generated and inspect query plans when performance matters." },
      { type: "steps", heading: "Install and configure", steps: [
        { title: "Install dependencies", detail: "Install drizzle-orm and pg at runtime. Add drizzle-kit and the pg type definitions as development dependencies. Keep package versions compatible with your Node.js runtime." },
        { title: "Configure credentials", detail: "Set DATABASE_URL in the environment. Never commit database credentials and use a restricted application role." },
        { title: "Configure Drizzle Kit", detail: "Set dialect to postgresql, point schema to ./src/db/schema.ts, choose an output directory such as ./drizzle, and provide the database URL through the environment." }
      ]},
      { type: "code", heading: "Define tables and constraints", language: "typescript", label: "src/db/schema.ts", code: `import {
  pgTable, serial, text, boolean, timestamp, integer, index
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow().notNull(),
});

export const tasks = pgTable("tasks", {
  id: serial("id").primaryKey(),
  ownerId: integer("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  completed: boolean("completed").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow().notNull(),
}, (table) => [
  index("tasks_owner_created_idx").on(table.ownerId, table.createdAt)
]);` },
      { type: "text", heading: "Generate and apply migrations", content: "A schema file describes the desired structure; it does not automatically change a live database. Generate migrations after schema changes, inspect the generated SQL, test it against a disposable database, and commit the migration files. Run migrations as a controlled deployment step rather than independently in every application instance." },
      { type: "code", heading: "Migration workflow", language: "bash", label: "terminal", code: `npx drizzle-kit generate
# Review the generated SQL before applying it.
npx drizzle-kit migrate` },
      { type: "code", heading: "Create a shared PostgreSQL pool", language: "typescript", label: "src/db/client.ts", code: `import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema.js";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
});

export const db = drizzle(pool, { schema });
export { pool };` },
      { type: "code", heading: "Typed CRUD operations", language: "typescript", label: "src/repositories/tasks.ts", code: `import { desc, eq, and } from "drizzle-orm";
import { db } from "../db/client.js";
import { tasks } from "../db/schema.js";

export async function createTask(ownerId: number, title: string) {
  const [task] = await db.insert(tasks)
    .values({ ownerId, title })
    .returning();
  return task;
}

export async function listTasks(ownerId: number) {
  return db.select()
    .from(tasks)
    .where(eq(tasks.ownerId, ownerId))
    .orderBy(desc(tasks.createdAt), desc(tasks.id));
}

export async function completeTask(ownerId: number, taskId: number) {
  const [task] = await db.update(tasks)
    .set({ completed: true })
    .where(and(eq(tasks.id, taskId), eq(tasks.ownerId, ownerId)))
    .returning();
  return task ?? null;
}` },
      { type: "text", heading: "Joins and relations", content: "Use joins when a query needs columns from related tables. Drizzle also supports relation metadata for relational query APIs, but that metadata does not create database constraints. Keep real foreign keys in PostgreSQL and choose query shapes based on the data your endpoint actually needs." },
      { type: "code", heading: "Join tasks and users", language: "typescript", label: "tasks-with-users.ts", code: `import { eq } from "drizzle-orm";
import { db } from "../db/client.js";
import { tasks, users } from "../db/schema.js";

const rows = await db
  .select({
    taskId: tasks.id,
    title: tasks.title,
    ownerEmail: users.email,
  })
  .from(tasks)
  .innerJoin(users, eq(tasks.ownerId, users.id));` },
      { type: "code", heading: "Group related writes in a transaction", language: "typescript", label: "transaction.ts", code: `await db.transaction(async (tx) => {
  const [user] = await tx.insert(users)
    .values({ email: "learner@example.com" })
    .returning({ id: users.id });

  await tx.insert(tasks).values({
    ownerId: user.id,
    title: "Complete the database module",
  });
});` },
      { type: "callout", calloutType: "warning", heading: "Pool sizing matters", content: "Reuse a shared pool per process, not a new pool for each request. Ten app instances with a pool maximum of twenty can attempt up to two hundred database connections. Size pools across the whole deployment and close them during graceful shutdown." },
      { type: "checklist", heading: "Competency checklist", items: ["Define PostgreSQL tables and constraints in TypeScript", "Infer select and insert types", "Generate, inspect, and apply migrations", "Reuse and size a connection pool", "Implement scoped CRUD repository functions", "Write joins and understand relation metadata", "Use transactions for multi-step writes", "Inspect generated SQL and query plans"] }
    ],
    quiz: [
      { question: "What does a Drizzle schema definition do by itself?", options: ["Immediately alters every database", "Describes the desired schema and supplies types; migrations apply changes", "Replaces PostgreSQL constraints", "Deploys the API"], correctIndex: 1, explanation: "Schema definitions and migrations are separate. Generate, inspect, and apply migrations to the target database." },
      { question: "Why reuse a shared Pool in a Node.js service?", options: ["To avoid unbounded connections per request", "To disable transactions", "To eliminate SQL", "To bypass authentication"], correctIndex: 0, explanation: "A bounded shared pool controls connection use and reuses established connections." },
      { question: "Do Drizzle relations replace PostgreSQL foreign keys?", options: ["Yes", "Only in production", "No; relations help compose queries, while constraints enforce integrity", "Only with TypeScript"], correctIndex: 2, explanation: "Database constraints remain the final integrity boundary." }
    ]
  }
};

export default TOPIC_CONTENT_BACKEND_STACK;

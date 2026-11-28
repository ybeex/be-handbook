# Fastify + Drizzle Playground Runner

## Decision

The Fastify + Drizzle lesson must run as a real Node.js project in an isolated Linux workspace. It must not use the existing browser iframe runtime, browser shims, or an in-memory imitation of Fastify/Drizzle as its execution engine.

CodeMirror is the editor, not the runtime. The runner owns files, dependencies, processes, PostgreSQL, terminal output, and preview routing.

## Learner experience

1. Opening the lesson creates or resumes the learner's workspace.
2. The editor loads the complete project tree and the workspace's current file contents.
3. The learner edits multiple files. Changes are saved to the workspace with debounced writes and an explicit save state.
4. **Run** starts the configured command in the workspace. For this lesson that is `npm run dev`.
5. The terminal streams stdout and stderr, including install, TypeScript, Fastify, and Drizzle output.
6. When Fastify binds its configured port, the runner exposes a same-origin, short-lived preview URL through a reverse proxy.
7. Requests made in the preview reach the learner's actual Fastify process. API responses and database tables are displayed in dedicated preview/data views.
8. Stop terminates the process. Restart reuses the saved files and database volume.

The editor, terminal, preview, and data inspector should be persistent regions of one workspace. Use the existing Split / Code / Preview layout selector; do not add separate collapse or full-view buttons to each pane.

## Runtime topology

```text
Browser
  ├── CodeMirror multi-file editor
  ├── xterm.js terminal
  ├── API preview / data inspector
  └── WebSocket: workspace events + terminal stream
          │
          ▼
Next.js application
  ├── Auth + learner ownership checks
  ├── Workspace/session API
  └── Runner orchestration client
          │
          ▼
Fastify runner service
  ├── Workspace provider adapter
  ├── Session lifecycle + quotas
  ├── File sync / command execution
  └── Preview proxy + port discovery
          │
          ▼
Isolated workspace per learner
  ├── Persistent project volume
  ├── Prebuilt Node.js toolchain + cached dependencies
  ├── Fastify process
  └── Isolated PostgreSQL database/service
```

The orchestration API must never execute learner code in the Next.js or orchestration process. It only asks the sandbox provider to create workspaces, sync files, execute commands, stream output, and stop processes.

## Prebuilt workspace image

Build and version a reusable image rather than installing dependencies on every Run:

- Linux base image, non-root learner user, Node.js 22 LTS, npm and Corepack.
- Fastify 5, Drizzle ORM, `pg`, `drizzle-kit`, TypeScript, `tsx`, Vitest, and common type packages.
- PostgreSQL client utilities (`psql`) for database lessons.
- Project dependencies installed from the lesson's lockfile during image build or cached package layers.
- A workspace bootstrap script that copies the lesson starter files without overwriting an existing learner project.

Pin image versions and dependency lockfiles. Do not promise preinstalled dependencies based only on a `package.json` manifest.

Suggested lesson scripts:

```json
{
  "scripts": {
    "dev": "tsx watch src/server.ts",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "db:generate": "drizzle-kit generate",
    "db:migrate": "drizzle-kit migrate",
    "db:studio": "drizzle-kit studio"
  }
}
```

## Runner API contract

Keep provider-specific SDKs behind a small interface so the application can move between Daytona, a gVisor-backed Docker host, or another provider without rewriting the editor.

### HTTP endpoints

| Method | Endpoint | Responsibility |
|---|---|---|
| POST | `/api/runner/workspaces` | Create or resume the authenticated learner's workspace |
| GET | `/api/runner/workspaces/:id` | Return state, resource limits, and preview status |
| PUT | `/api/runner/workspaces/:id/files` | Apply a validated file batch |
| POST | `/api/runner/workspaces/:id/commands` | Start an allowlisted lesson command |
| POST | `/api/runner/workspaces/:id/stop` | Stop the active process |
| DELETE | `/api/runner/workspaces/:id` | Destroy the workspace when retention expires or the learner deletes it |

### WebSocket events

Use an authenticated, workspace-scoped WebSocket for:

- `terminal.stdout` and `terminal.stderr`
- `process.started`, `process.exited`, and `process.error`
- `preview.ready` and `preview.unavailable`
- `workspace.status`
- terminal input and resize messages

Each message carries a workspace ID and process/run ID. Reject messages for workspaces the authenticated learner does not own. Apply backpressure and cap retained terminal output.

### Provider interface

Define an internal interface along these lines:

```ts
type WorkspaceStatus =
  | "creating"
  | "starting"
  | "ready"
  | "running"
  | "stopping"
  | "stopped"
  | "failed";

interface RunnerProvider {
  createWorkspace(input: {
    ownerId: string;
    template: string;
    image: string;
    resources: { cpu: number; memoryMb: number; diskMb: number };
  }): Promise<{ providerWorkspaceId: string }>;

  startWorkspace(providerWorkspaceId: string): Promise<void>;
  writeFiles(providerWorkspaceId: string, files: Array<{
    path: string;
    content: string;
  }>): Promise<void>;
  execute(providerWorkspaceId: string, input: {
    command: string;
    args: string[];
    cwd: string;
    env?: Record<string, string>;
  }): Promise<{ processId: string }>;
  stopProcess(providerWorkspaceId: string, processId: string): Promise<void>;
  getPreviewUrl(providerWorkspaceId: string, port: number): Promise<string>;
  destroyWorkspace(providerWorkspaceId: string): Promise<void>;
}
```

The interface is an application boundary, not a claim that a particular provider has these exact method names. Implement its adapter against the provider's current SDK/API.

Do not accept an arbitrary command from the browser. The server maps a lesson action such as `run`, `test`, or `typecheck` to a fixed command/argument list. If a general terminal is offered later, it still runs inside the isolated workspace under strict limits.

## PostgreSQL isolation

Give each workspace a dedicated database or isolated database instance. Never point learner code at the handbook's production database or a shared database containing other learners' data.

Recommended first implementation:

- One managed PostgreSQL server for the platform.
- A unique database and restricted role per learner workspace.
- A random credential generated server-side and injected only into that workspace.
- Network policy allowing the workspace to reach only its assigned database and required package registries.
- Database quotas and automatic cleanup for expired ephemeral workspaces.
- Persistent learner data only where the curriculum requires it; otherwise resettable lesson databases.

For higher isolation, move to a separate PostgreSQL container/service per workspace. Do not expose the database port publicly.

## Security boundaries

Treat every source file, shell command, package script, HTTP request, and database query as hostile.

- Run each learner workspace in a dedicated sandbox; prefer gVisor for the first production deployment. Evaluate Firecracker later if stronger VM isolation is required.
- Never mount the host Docker socket into a learner workspace.
- Run as non-root with dropped Linux capabilities, seccomp, and read-only base filesystem.
- Apply CPU, memory, PID, disk, process-time, and concurrent-workspace limits.
- Default-deny outbound networking; allow only explicitly required destinations.
- Keep platform credentials and other learners' data outside the workspace.
- Validate file paths and reject traversal, symlinks escaping the workspace, oversized files, and excessive file counts.
- Authenticate preview URLs with short-lived signed tokens and route only to the owning workspace.
- Enforce idle shutdown, maximum session duration, per-user concurrency, and request rate limits.
- Record lifecycle and resource usage without logging secrets or environment variable values.

A plain Docker container on a shared host is not a sufficient security boundary for arbitrary untrusted code unless the host and runtime are configured accordingly. The Docker socket must never be available to learners.

## Persistence and lifecycle

Persist project files independently from the compute sandbox. A sandbox can be destroyed and recreated without losing the learner's project.

Suggested states:

- **Stopped** — files and metadata persist; no compute is allocated.
- **Starting** — sandbox and database are being prepared.
- **Ready** — workspace is available; no learner process is running.
- **Running** — command is active and terminal events are streaming.
- **Suspended** — provider has paused compute; resume on interaction.
- **Failed** — startup or execution failed; retain logs and allow restart.

Store owner, provider workspace ID, template/version, image version, status, last activity, resource usage, and persistent-volume reference in platform PostgreSQL. Use a queue for cleanup and suspension jobs.

## Preview and data panes

The preview is an HTTP proxy to the real Fastify port, not a generated iframe document. Discover readiness from the process/port health check; do not infer readiness merely because the command started.

For the data pane, provide an explicit database explorer endpoint that queries the learner's assigned database using a read-only inspector role. Render schema, tables, columns, row previews, and query results. Keep arbitrary SQL execution in the sandbox/lesson database, with statement timeouts and result-size limits.

## Implementation sequence

1. **Runner contract + local adapter:** implement workspace ownership, lifecycle states, file sync, command execution, logs, and preview proxy against a local isolated development runtime.
2. **Provider adapter:** add the selected cloud workspace provider behind `RunnerProvider`; do not couple UI components to its SDK.
3. **Prebuilt image:** build and test the pinned Fastify/Drizzle/PostgreSQL lesson image, including lockfile-based dependency caching.
4. **Real PostgreSQL:** provision isolated learner databases, inject scoped credentials, and wire Drizzle migrations.
5. **Workspace UI:** replace the browser simulation for this mode with file sync, xterm.js terminal streaming, process status, and proxied preview.
6. **Hardening:** add sandbox limits, network policy, quotas, signed preview URLs, idle shutdown, abuse tests, and observability.
7. **Curriculum integration:** expose runner state and actionable setup/runtime errors in the lesson, and preserve learner files between sessions.

## Acceptance tests

- Editing two imported files changes the actual running Fastify API after restart.
- `npm install` is not run on every Run; dependencies are already present in the versioned image/cache.
- `npm run typecheck`, `npm test`, `drizzle-kit generate`, and `drizzle-kit migrate` execute in the learner workspace.
- A POST request reaches the learner's Fastify server and persists a row in that learner's PostgreSQL database.
- A second learner cannot read files, terminal output, preview traffic, environment variables, or database rows belonging to the first learner.
- Stop terminates the learner process; idle timeout releases compute while preserving project files.
- A failed build displays its actual stderr and exit code, not a simulated success message.

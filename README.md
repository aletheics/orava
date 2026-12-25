# Orava

Orava is a local-first desktop workspace for running, comparing, and reviewing coding-agent work.

It is designed around a task instead of a pile of chat windows. A task can use one agent, run the same prompt in parallel, or hand a result to a second agent for review. Every run stays in a persistent task timeline with its input, output, tools, state, and approval decision.

## Why Orava

Coding agents are good at different parts of a job. Switching between terminals loses context, hides the handoff, and makes it hard to decide whether a result is ready. Orava provides one calm desktop surface for the work that surrounds an agent.

- **Task-first workspace** keeps the goal, runs, handoffs, and approval in one place.
- **Three collaboration modes** support solo work, parallel comparison, and reviewer handoff.
- **Evidence-aware review** keeps outputs, tools, duration, and failure state visible before approval.
- **Local-first storage** persists projects and tasks in a local SQLite database.
- **Controlled adapters** run Claude Code and Codex through a sandboxed utility process with read-only defaults.
- **Demo mode** makes the product usable without API keys or a model account.

## Current status

Orava 0.1 is a working desktop MVP. It includes the shell, task composer, sidebar, task list, review view, handoff editor, approval state, JSON export, theme and language settings, a custom Orava mark, and the initial Claude Code and Codex adapters.

The default `demo` agent is deterministic. It reads no files and calls no model. Use it to explore the workflow before connecting real agents.

## Run locally

Requirements are Node.js 22 or newer and npm.

```text
npm install
npm run dev
```

For a production build:

```text
npm run build
```

The packaged desktop app uses Electron 44. The repository contains an Electron cache setup for offline Windows development when the normal download is unavailable.

## Connect agents

Orava searches `PATH` for `claude` and `codex`. You can override either executable with `ORAVA_CLAUDE_PATH` or `ORAVA_CODEX_PATH`.

The Claude Code adapter starts a read-only planning run with JSON stream output. The Codex adapter starts `codex exec` with a read-only sandbox and JSON events. Orava never exposes `ipcRenderer`, Node, or a child process to the renderer.

Only select projects you trust. Prompts and project content may be sent to the provider used by the chosen CLI and provider charges may apply.

## Project layout

```text
src/main/          Electron window, permissions, IPC, host supervision
src/preload/       Narrow contextBridge API
src/renderer/      React desktop UI, localization, task review experience
src/shared/        Task contracts and state helpers
src/agent-host/    Agent adapters, demo runner, SQLite task persistence
docs/              Product strategy, architecture, and connector notes
build/             Installer resources and app icons
```

The `references/` directory contains local research material and is intentionally ignored by Git. The `.claude/` skills are also local project instructions and are not part of the public source tree.

## Architecture and safety

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/CONNECTORS.md](docs/CONNECTORS.md), and [docs/ORAVA_STRATEGY.md](docs/ORAVA_STRATEGY.md).

- Renderer state is a cache view. The agent host owns task state.
- IPC arguments are validated before they reach the host.
- The renderer runs with `sandbox`, `contextIsolation`, and `nodeIntegration: false`.
- External navigation and window creation are blocked.
- The host runs outside the UI process and is supervised by Electron main.
- Project paths are chosen through a native dialog instead of being typed into an untrusted IPC call.

## Verification

```text
npm run typecheck
npm test
npm run architecture:check
npm run build
```

## License

Orava is distributed under the MIT License. See [LICENSE](LICENSE).

# Orava

Orava is a local-first desktop workspace for running, comparing, and reviewing coding-agent work.

> **From agent output to an approved result.**

Most agent tools make it easy to start a conversation. Complex work still needs planning, handoff, review, and a record of what happened. Orava gives those steps one calm desktop workspace.

## What it does

- **Task-first workflow** keeps the goal, project, mode, runs, handoff, and approval together.
- **Solo, parallel, and review modes** let you run one agent, compare two agents, or pass a result to another reviewer.
- **Evidence-aware review** shows output, tools, duration, failure state, and the next decision in one view.
- **Local-first persistence** stores task history in a local SQLite database.
- **Controlled connectors** run Claude Code and Codex from a supervised utility process with read-only defaults.
- **Demo mode** provides a deterministic, cost-free path for onboarding, UI checks, and screenshots.
- **Focused desktop UI** uses a compact project sidebar, a centered task composer, a sheet-like work area, and a collapsible review panel.

![Orava workspace](build/icons/512x512.png)

## Quick start

Requirements are Node.js 22 or newer and npm.

```bash
npm install
npm run dev
```

Build the desktop application:

```bash
npm run build
```

Run the checks:

```bash
npm run format:check
npm run typecheck
npm test
npm run architecture:check
```

## First task

1. Start Orava and keep the `demo` Agent selected.
2. Type a goal such as `梳理这个项目的架构`.
3. Choose **单独运行**, **并行对比**, or **交接复核**.
4. Start the task and open the result from the task list.
5. Edit the handoff or review prompt in the composer.
6. Approve the task or export its JSON record.

The demo connector reads no files, calls no provider, and never changes a project. It is the recommended first-run experience.

## Connect real agents

Orava searches `PATH` for `claude` and `codex`. Set an override when needed:

```powershell
$env:ORAVA_CLAUDE_PATH = 'C:\tools\claude.exe'
$env:ORAVA_CODEX_PATH = 'C:\tools\codex.exe'
```

The Claude Code connector starts a read-only planning run with stream JSON output. The Codex connector starts `codex exec` with a read-only sandbox and JSON events. Orava keeps provider-specific event parsing in `src/agent-host/connectors.ts`.

Only choose projects you trust. Prompts and project content may be sent to the provider used by the selected CLI and provider charges may apply.

## Architecture

```text
Electron main
  ├─ BrowserWindow, native dialogs, trusted IPC, host supervision
  └─ sandboxed preload

Renderer
  ├─ task composer, sidebar, task list, review and settings
  └─ cache view of task state

Agent host
  ├─ SQLite persistence and state transitions
  ├─ demo connector
  ├─ Claude Code connector
  └─ Codex connector
```

The renderer never starts a process or reads the filesystem. IPC actions are validated. Agent processes run in the utility host with `shell: false`, timeouts, and termination handling. The renderer uses `sandbox: true`, `contextIsolation: true`, and `nodeIntegration: false`. External navigation and permission requests are blocked.

Read the detailed documents:

- [Architecture](docs/ARCHITECTURE.md)
- [Connector contract](docs/CONNECTORS.md)
- [Product strategy](docs/ORAVA_STRATEGY.md)
- [Contributing in English](CONTRIBUTING.md)
- [中文贡献指南](CONTRIBUTING.zh-CN.md)
- [Agent guidance](AGENTS.md)

## Project layout

```text
src/main/          Electron lifecycle, native dialogs, IPC, host supervision
src/preload/       Typed contextBridge API
src/renderer/      React UI, themes, localization, task review
src/shared/        Domain contracts and state helpers
src/agent-host/    SQLite state, demo runner, agent adapters
scripts/           Architecture checks
tests/             Domain and smoke tests
docs/              Architecture, connector, and product documents
build/             Installer resources and application icons
```

The local `references/` directory contains Kettu research material and is ignored by Git. The local `.claude/` skills are project instructions and are also ignored by Git.

## Roadmap

### 0.1 — workflow foundation

- Task workspace and task persistence
- Demo, Claude Code, and Codex connectors
- Solo, parallel, and handoff review modes
- Approval and JSON export
- Light/dark themes and Simplified Chinese/English copy

### 0.2 — evidence and project context

- File and Diff evidence with source locations
- Per-stage budgets, token and duration summaries
- Project memory with explicit edit and delete actions
- Retry, stop, and stage rollback
- Stronger connector fixtures and GUI smoke coverage

### Later

- Browser and document research workers
- Remote development hosts
- Scheduled routines
- Team workspaces and audit records
- Template and connector marketplace
- Mobile approval surface

## License

Orava is distributed under the MIT License. See [LICENSE](LICENSE).

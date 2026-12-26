<h1 align="center">
  <a href="https://github.com/aletheics/orava"><img src="build/icons/512x512.png" alt="Orava" width="64" valign="middle" /></a> Orava
</h1>

<p align="center">
  <img src="https://img.shields.io/badge/license-MIT-08C?style=flat" alt="License: MIT" />
  <img src="https://img.shields.io/badge/Node.js-22.16%2B-339933?style=flat&amp;logo=nodedotjs&amp;logoColor=white" alt="Node.js 22.16 or newer" />
  <img src="https://img.shields.io/badge/Electron-44-47848F?style=flat&amp;logo=electron&amp;logoColor=white" alt="Built with Electron" />
  <img src="https://img.shields.io/badge/PRs-welcome-08C?style=flat" alt="Pull requests welcome" />
</p>

<p align="center">
  <sub><a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a></sub>
</p>

<h2 align="center">From agent output to an approved result.</h2>

<p align="center">
  Orava is a local-first desktop workspace for running, comparing, and reviewing coding-agent work.<br />
  Keep the goal, the project, every run, the handoff, and the final decision together in one calm place.
</p>

<p align="center">
  <strong>Goal</strong> → <strong>Run</strong> → <strong>Compare</strong> → <strong>Hand off</strong> → <strong>Review</strong> → <strong>Approve</strong>
</p>

Most agent tools make it easy to start a conversation. Complex work still needs planning, handoff, review, and a record of what happened. Orava gives those steps one desktop workspace instead of scattering them across terminals, notes, and chat history.

## Features

<table>
<tr>
<td width="30%" valign="top"><strong>Task-first workflow</strong></td>
<td>Goal, project, mode, agent runs, handoff text, approval, and export live on one task record. A task is the root object — conversations are just one kind of activity inside it.</td>
</tr>
<tr>
<td width="30%" valign="top"><strong>Solo, Compare, and Handoff modes</strong></td>
<td>Run one agent, send the same task to two agents in parallel, or pass a result to an independent reviewer with an editable handoff prompt.</td>
</tr>
<tr>
<td width="30%" valign="top"><strong>Evidence-aware review</strong></td>
<td>Output, tool activity, duration, failure state, and the next decision sit in one panel so you can judge the result instead of guessing.</td>
</tr>
<tr>
<td width="30%" valign="top"><strong>Local-first persistence</strong></td>
<td>Task history is stored in a local SQLite database. Runs interrupted by a restart are recovered as stopped, never left looking active.</td>
</tr>
<tr>
<td width="30%" valign="top"><strong>Controlled connectors</strong></td>
<td>Claude Code and Codex launch from a supervised utility process with read-only defaults, timeouts, and termination handling.</td>
</tr>
<tr>
<td width="30%" valign="top"><strong>Focused desktop UI</strong></td>
<td>Compact project sidebar, centered task composer, sheet-like work area, and a collapsible review panel — with light/dark themes and English or Simplified Chinese copy.</td>
</tr>
</table>

**Also in the box:**

- **Approve and export**: Approve a task waiting for review and export its JSON record.
- **Retry, stop, and continue**: Stop a running task, retry a failed one, and keep partial results from parallel runs instead of blocking the whole task.
- **Read-only by default**: Claude Code starts in plan mode with `Read,Glob,Grep`; Codex starts with `--sandbox read-only`.
- **Per-run controls** let you select local models and reasoning effort. Choose read-only or project editing at launch with Request approval. Full access may change files outside the project and run commands after a native confirmation. Parallel comparison remains read-only.
- **Trusted-projects prompt**: Orava warns that selected CLIs may send task and project data to providers and incur charges.
- **Appearance and language**: Choose light, dark, or system appearance, and switch between English and Simplified Chinese at any time.

## Supported agents

Orava is a GUI and orchestration layer. It does not implement a model; it launches the agent CLIs you already have installed.

<p>
  <kbd>Claude Code</kbd> &nbsp;
  <kbd>Codex</kbd> &nbsp;
  <kbd>+ any connector you add</kbd>
</p>

| Agent           | How Orava runs it                                                                               | Default safety       |
| --------------- | ----------------------------------------------------------------------------------------------- | -------------------- |
| **Claude Code** | `claude -p --verbose --output-format stream-json --include-partial-messages --no-session-persistence --permission-mode plan --tools Read,Glob,Grep` | Read-only plan mode. |
| **Codex**       | `codex exec --sandbox read-only --skip-git-repo-check --ephemeral --json -`, prompt written to stdin.       | Read-only sandbox.   |

Orava searches `PATH` and common local bin folders for `claude` and `codex`. Set an override when needed:

```powershell
$env:ORAVA_CLAUDE_PATH = 'C:\tools\claude.exe'
$env:ORAVA_CODEX_PATH = 'C:\tools\codex.exe'
```

> **Use trusted projects only.** Prompts and project content may be sent to the provider used by the selected CLI, and provider charges may apply.

## Quick start

Requirements: Node.js 22.16 or newer and npm (pnpm also works).

```bash
npm install
npm run dev
```

Before starting, install and sign in to Claude Code or Codex in your terminal. Orava launches the CLI already installed on your computer.

1. Add or select a project folder.
2. Type a goal such as `Map the project architecture`.
3. Choose **Solo**, **Compare**, or **Handoff** (单独运行 / 并行对比 / 交接复核).
4. Start the task and open the result from the task list.
5. Edit the handoff or review prompt in the composer.
6. Approve the task or export its JSON record.

### Build and checks

```bash
npm run build            # typecheck and build main, preload, and renderer bundles
npm run dist:win         # package an unpacked Windows app directory
```

```bash
npm run format:check
npm run typecheck
npm test
npm run architecture:check
npm run build
```

| Command           | Purpose                                                           |
| ----------------- | ----------------------------------------------------------------- |
| `npm run dev`     | Start the Electron app with hot reload.                           |
| `npm run preview` | Preview the production build.                                     |
| `npm run lint`    | Run the architecture check and TypeScript typecheck.              |
| `npm run smoke`   | Verify interrupted tasks, approval, restart and JSON export offline in a temporary Electron profile. |
| `npm test`        | Run domain tests with `tsx --test`.                               |

### Check your local agents

On Windows, `npm run dist:win` reuses the installed Windows Electron runtime and builds `dist/win-unpacked/Orava.exe`. Keep the whole directory together. Use `npm run test:packaged` to check startup and CLI detection in that copy. Add `-- --live` to verify a read-only comparison through the attachment confirmation dialog. This sends synthetic files to both providers and may incur charges.

After building, run `npm run test:ui` to check the composer using a temporary workspace. Run `npm run test:live` to check CLI discovery locally. Detection alone does not verify your account or model access.

To verify a response, sign in through the CLI and run `npm run test:live -- --live`. This starts Electron in an isolated workspace and sends a generated text file and image to both configured providers in read-only mode. Provider charges may apply. Append `codex` or `claude` to test just one agent.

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
  ├─ Claude Code connector
  └─ Codex connector
```

Use **+** to attach text, images, folder listings, project outputs or window snapshots. Choose project mentions, prompt shortcuts and delegation in the same menu. Follow-ups can also open a separate chat. Each turn accepts up to six attachments. UTF-8 text, directory listings and project outputs share a 128 KiB limit. PNG, JPEG and WebP images share a 12 MiB limit. Pasted images with matching names receive numbered suffixes. A mention inserts the relative path into the message. Confirming sends the attachments to the selected CLI and its provider, or to both in a comparison. Run history stores attachment names and sizes. Agent replies may quote the contents.

The renderer never starts a process or opens arbitrary filesystem paths. IPC actions are validated in shared contracts and again in the main process. The preload exposes `send`, `subscribe` and `pick`. Agent processes run in the utility host with `shell: false`, timeouts, and termination handling. The renderer uses `sandbox: true`, `contextIsolation: true`, and `nodeIntegration: false`. External navigation, new windows, and permission requests are blocked.

Read the detailed documents:

- [Architecture](docs/ARCHITECTURE.md)
- [Connector contract](docs/CONNECTORS.md)
- [Product strategy](docs/ORAVA_STRATEGY.md)
- [Contributing in English](CONTRIBUTING.md)
- [中文贡献指南](CONTRIBUTING.zh-CN.md)
- [Security policy](SECURITY.md)
- [Agent guidance](AGENTS.md)

## Project layout

```text
src/main/          Electron lifecycle, native dialogs, IPC, host supervision
src/preload/       Typed contextBridge API
src/renderer/      React UI, themes, localization, task review
src/shared/        Domain contracts, state helpers, locale catalogs
src/agent-host/    SQLite state and agent adapters
public/            Static assets served to the renderer
scripts/           Architecture checks
tests/             Domain and smoke tests
docs/              Architecture, connector, and product documents
build/             Installer resources and application icons
```

The local `references/` directory contains research material and is ignored by Git. The local `.claude/` skills are project instructions and are also ignored by Git.

## Roadmap

### 0.1 — workflow foundation

- Task workspace and task persistence
- Claude Code and Codex connectors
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

## Community and support

- **Issues and ideas**: Open an issue on [GitHub](https://github.com/aletheics/orava/issues).
- **Security**: Do not report vulnerabilities publicly. Follow the [security policy](SECURITY.md).
- **Contributing**: Read [CONTRIBUTING.md](CONTRIBUTING.md) or the [中文贡献指南](CONTRIBUTING.zh-CN.md) before opening a pull request.
- **Agents working on this repo**: See [AGENTS.md](AGENTS.md).

## License

Orava is distributed under the MIT License. See [LICENSE](LICENSE).

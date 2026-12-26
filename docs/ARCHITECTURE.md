# Orava architecture

## Runtime map

```text
Electron main
  ├─ BrowserWindow with sandboxed preload
  ├─ typed IPC and native dialogs
  └─ supervised agent host

Renderer
  ├─ task composer and sidebar
  ├─ task timeline and handoff editor
  └─ review panel and settings

Agent host
  ├─ SQLite task persistence
  ├─ Claude Code adapter
  └─ Codex adapter
```

The preload exposes send, subscribe and pick. Main validates the sender frame and request before dispatch. The renderer can read files chosen in the browser, dropped or pasted by the user. Start and continue accept up to six attachments per turn. Main and host validate names, formats and separate totals for UTF-8 text (128 KiB) and images (12 MiB). The host appends text attachments as JSON to the prompt. Claude receives images in a structured message. Codex receives temporary image paths which the host cleans up on process close. Run.files stores only names and byte counts. Responses and logs may quote content. Follow-ups never automatically reattach files.

The narrow pick bridge accepts a validated kind, language and project. Main checks the frame and project membership before resolving a mention. Folder and window data come from native choices only. Images are bounded separately from text. Captures require explicit consent before enumerating window thumbnails and a second selection before attaching.

## Domain objects

- `Task` is the aggregate root. It owns the goal, project folder, mode, creation time, runs, and approval.
- `Run` is one attempt by one agent. It owns the input, streamed output, tools, state, and timings.
- `Agent` is a connector identity. The current release supports `codex` and `claude`.
- `phase(task)` derives the user-facing state. The renderer does not invent state transitions.
- `Action` describes workspace commands. ContextPick requests a native selection. Unknown or malformed actions are rejected.

## State flow

```text
new → running → done → continue
                 └──→ failed → continue or stop
                 └──→ stopped → continue
review mode: new → running → handoff → running → waiting → approved
parallel:    new → two running runs → partial or done
```

The project tree, recent sessions and search use the latest run start, completion or approval time. Ordinary sessions can continue immediately. Only explicit handoffs require review.

The host writes every task change to `workspace.sqlite`. On restart, runs that were marked `running` are converted to `stopped`, which prevents an orphaned process from looking active in the UI.

## Process and security rules

1. Electron main creates the window with `sandbox: true`, `contextIsolation: true`, and `nodeIntegration: false`.
2. Preload uses `contextBridge` and does not expose `ipcRenderer`.
3. IPC checks the sender frame and validates every action against shared contracts.
4. The host runs as an Electron utility process. Agent child processes run in the host, never in the renderer.
5. By default Claude Code starts in plan mode with read-only tools. Codex starts with `--sandbox read-only`. The main process resolves request approval into a read-only or approved workspace run. Full access uses a distinct cancel-first warning. Editing requires native confirmation per run against a registered project. The host records permission, model and effort on the run. Parallel comparisons reject edits.
6. Child processes use `shell: false`, inherit a controlled `PATH`, and have timeouts and termination handling.
7. External navigation, new windows, permission requests, and arbitrary web frames are blocked.

## UI boundaries

The UI follows the local UI skill. Colors, spacing, radius, motion, focus, reduced motion, and light/dark behavior use shared CSS tokens. Sidebar rows use a single moving glide highlight. The main work area has a quiet desk background, a sheet-like surface, compact rows, and a review panel that can be collapsed by switching tasks.

## Change protocol

For a new feature, update the shared contract first, then implement the host command, preload boundary, renderer state, localized copy, tests, and documentation in one vertical slice. Run `npm run typecheck`, `npm test`, `npm run architecture:check`, and `npm run build` before pushing.

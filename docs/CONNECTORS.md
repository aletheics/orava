# Agent connectors

Orava keeps provider-specific details inside `src/agent-host/connectors.ts`. The renderer depends on the normalized `Run` contract and never depends on a provider event schema.

## Supported adapters

### Claude Code

Read-only turns use `claude -p --verbose --output-format stream-json --include-partial-messages --no-session-persistence --permission-mode plan --tools Read,Glob,Grep`. The host appends streamed text deltas, reconciles each completed assistant block with its partial text, and records tool names and terminal errors separately. Images select `--input-format stream-json`. Each image block carries its MIME type and base64 bytes, followed by the text prompt.

### Codex

Read-only turns use `codex exec --sandbox read-only --skip-git-repo-check --ephemeral --json -`. Each photo adds a separate `--image` argument before `--json` so the final `-` always selects standard input for the prompt. The host consumes JSON lines for completed messages, tools and turn failures. A transient error can be followed by a successful turn. The host keeps its diagnostic for unsuccessful exits.

## Authentication and lifecycle

Install and sign in to each CLI using its own documented workflow before launching a task. The utility host inherits the desktop environment and uses the installed CLI's configuration. Detection checks for a usable executable. A discovered CLI or model may still require sign-in or billing access. Starting a run may transmit prompts, attachments and other project context to the configured provider and incur charges. Orava asks both CLIs to skip saving a resumable CLI session. Provider retention, custom hooks and CLI diagnostics depend on each installation.

Runs time out after 15 minutes. Stop requests target the process tree on Windows or process group on Unix. The host removes staged image files on cancellation and retries on process close. During normal shutdown it waits for child cleanup within the main process shutdown deadline. An abrupt system or process failure can leave temporary files behind.

## Native permission choices

Request approval asks before each launch. The user may cancel, run read-only or allow project edits once (Codex workspace-write or Claude acceptEdits with Read, Glob, Grep, Edit and Write). This is a launch decision, not interactive tool approval. Full access requires separate native consent every run, with cancellation selected by default. It requests Codex danger-full-access or Claude bypassPermissions with its normal tool set. External CLI restrictions still apply. Parallel launches are always read-only. Previous edit and readonly records retain their historical meanings.

## Local models

The utility host reads Codex config.toml and visible models_cache.json entries under CODEX_HOME, and Claude settings.json and model environment overrides under CLAUDE_CONFIG_DIR. These default to ~/.codex and ~/.claude. Startup and manual refresh publish a sanitized catalog per CLI. Cache entries do not prove account access. Orava never contacts a provider for discovery.

Start and continue accept an optional model ID checked against the selected catalog in main and host. Auto leaves the CLI default intact. Each run records the requested model. In a comparison the other CLI uses its own defaults.

Reasoning effort is optional on start and continue. The host reads supported levels and defaults from the Codex model cache and the configured effort from TOML. Claude Code choices reflect CLI flags, not provider entitlements. Main and host verify each override against the chosen model. Only explicit overrides are stored in the run and passed as `--effort`. Default sends no flag.

## Path overrides

Set `ORAVA_CLAUDE_PATH` or `ORAVA_CODEX_PATH` to an absolute executable path outside `PATH`. On Windows use an `.exe` file. The host also checks the desktop Codex bin folder and the npm global folder. For npm installations it looks for Claude's native executable or runs the package's JavaScript entry point through a detected Node executable. It never starts a command shell.

## Adding a connector

1. Add the connector name to `Agent` and the localized label.
2. Add detection and safe default flags in `connectors.ts`.
3. Normalize its output through `consume` into `Run.output`, `Run.tools`, and `Run.error`.
4. Keep destructive tools disabled by default.
5. Add a deterministic mock or fixture test.
6. Document authentication, sandbox mode, network behavior, and cost expectations here.

## Follow-ups

The utility host prepends up to ten consecutive turns with the same agent, limited to 32,000 characters of prior text. Failed attempts and attachment bodies are omitted. Switching agents starts fresh unless the user explicitly supplies a result. The first review handoff uses its editable packet. Only the new message is stored on the new run.

## Local context menu

Ctrl+U, paste and drop attach text or PNG, JPEG and WebP. Up to six items share 128 KiB of text and 12 MiB of photos. Claude receives stream JSON image blocks. Codex receives temporary image files removed at process exit. SQLite records only names and sizes. Session outputs can be attached as Markdown. Folder trees include up to 500 visible entries and skip links, hidden names and node_modules. Mentions insert a project-relative path. Quick commands insert editable prompts. Delegation changes the recipient for the next send. Side chat starts a separate conversation in this project. There is no paired remote host or embedded browser. Capture uses the native window chooser flow, including external browser windows.

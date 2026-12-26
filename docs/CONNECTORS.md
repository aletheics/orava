# Agent connectors

Orava keeps provider-specific details inside `src/agent-host/connectors.ts`. The renderer depends on the normalized `Run` contract and never depends on a provider event schema.

## Supported adapters

### Claude Code

Orava starts `claude -p --verbose --output-format stream-json --permission-mode plan --tools Read,Glob,Grep`. The adapter consumes JSON lines and extracts assistant text, tool names, and errors.

### Codex

Orava starts `codex exec --sandbox read-only --skip-git-repo-check --json -` and writes the prompt to standard input. The adapter consumes JSON lines and extracts message text, tools, and turn failures.

## Native permission choices

Request approval asks before each launch. The user may cancel, run read-only or allow project edits once (Codex workspace-write or Claude acceptEdits with Read, Glob, Grep, Edit and Write). This is a launch decision, not interactive tool approval. Full access requires separate native consent every run, with cancellation selected by default. It requests Codex danger-full-access or Claude bypassPermissions with its normal tool set. External CLI restrictions still apply. Parallel launches are always read-only. Previous edit and readonly records retain their historical meanings.

## Local models

The utility host reads Codex config.toml and visible models_cache.json entries under CODEX_HOME, and Claude settings.json and model environment overrides under CLAUDE_CONFIG_DIR. These default to ~/.codex and ~/.claude. Startup and manual refresh publish a sanitized catalog per CLI. Cache entries do not prove account access. Orava never contacts a provider for discovery.

Start and continue accept an optional model ID checked against the selected catalog in main and host. Auto leaves the CLI default intact. Each run records the requested model. In a comparison the other CLI uses its own defaults.

Reasoning effort is optional on start and continue. The host reads supported levels and defaults from the Codex model cache and the configured effort from TOML. Claude Code choices reflect CLI flags, not provider entitlements. Main and host verify each override against the chosen model. Only explicit overrides are stored in the run and passed as `--effort`. Default sends no flag.

## Path overrides

Set `ORAVA_CLAUDE_PATH` or `ORAVA_CODEX_PATH` when the executable is outside `PATH`. Orava also checks common local bin folders on desktop systems.

## Adding a connector

1. Add the connector name to `Agent` and the localized label.
2. Add detection and safe default flags in `connectors.ts`.
3. Normalize its output through `consume` into `Run.output`, `Run.tools`, and `Run.error`.
4. Keep destructive tools disabled by default.
5. Add a deterministic mock or fixture test.
6. Document authentication, sandbox mode, network behavior, and cost expectations here.

## Follow-ups

The utility host prepends up to ten consecutive turns with the same agent, limited to 32,000 characters of prior text. Failed attempts and attachment bodies are omitted. Switching agents starts fresh unless the user explicitly supplies a result. The first review handoff uses its editable packet. Only the new message is stored on the new run.

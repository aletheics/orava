# Agent connectors

Orava keeps provider-specific details inside `src/agent-host/connectors.ts`. The renderer depends on the normalized `Run` contract and never depends on a provider event schema.

## Supported adapters

### Demo

The demo adapter returns deterministic Chinese or English output after a short delay. It is safe for screenshots, UI smoke tests, and onboarding.

### Claude Code

Orava starts `claude -p --verbose --output-format stream-json --permission-mode plan --tools Read,Glob,Grep`. The adapter consumes JSON lines and extracts assistant text, tool names, and errors.

### Codex

Orava starts `codex exec --sandbox read-only --skip-git-repo-check --json -` and writes the prompt to standard input. The adapter consumes JSON lines and extracts message text, tools, and turn failures.

## Path overrides

Set `ORAVA_CLAUDE_PATH` or `ORAVA_CODEX_PATH` when the executable is outside `PATH`. Orava also checks common local bin folders on desktop systems.

## Adding a connector

1. Add the connector name to `Agent` and the localized label.
2. Add detection and safe default flags in `connectors.ts`.
3. Normalize its output through `consume` into `Run.output`, `Run.tools`, and `Run.error`.
4. Keep destructive tools disabled by default.
5. Add a deterministic mock or fixture test.
6. Document authentication, sandbox mode, network behavior, and cost expectations here.

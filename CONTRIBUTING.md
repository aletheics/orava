# CONTRIBUTING.md

Thanks for helping with Orava.

## Before changing code

Read [AGENTS.md](./AGENTS.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), and the relevant local skill under `.claude/skills/`. Keep a change focused on one task or bug. Open an issue first for a new dependency, a process-boundary change, a new connector, or a large UI direction.

## Development

Requirements are Node.js 22 or newer and npm.

```text
npm install
npm run dev
```

Use the deterministic `demo` agent while building UI. It avoids network calls and model costs. Set `ORAVA_CLAUDE_PATH` or `ORAVA_CODEX_PATH` only when testing a real connector.

## Checks before a pull request

```text
npm run format:check
npm run typecheck
npm test
npm run architecture:check
npm run build
```

For UI changes, inspect light and dark themes, narrow and wide windows, keyboard focus, long content, empty states, errors, reduced motion, and the running demo task. Include before and after screenshots for visible changes.

## Pull requests

Use a focused branch and a Conventional Commit title such as `feat(review): add evidence filtering` or `fix(host): stop a timed out run`. Explain the user problem, the implementation, edge cases, and verification. Do not include generated `out/`, `dist/`, `.smoke/`, `references/`, or `.claude/` content.

A pull request must not weaken IPC validation, expose Node to the renderer, or bypass the agent host. A new connector must document its command, permissions, authentication, network behavior, output events, and cost expectations in [docs/CONNECTORS.md](docs/CONNECTORS.md).

## Code style

The repository uses UTF-8, LF line endings, two spaces, single quotes, no semicolons, and a 100-column target. Prefer small modules with explicit names. Keep user-visible copy in locale catalogs rather than embedding English or Chinese in components.

## Licensing

Orava is MIT licensed. Do not copy source code or assets from the ignored Kettu reference. Permissive third-party code needs its original notice and source URL. Check new dependencies before adding them.

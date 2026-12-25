# AGENTS.md

Guidance for coding agents and contributors working in Orava.

## Project identity

Orava is a local-first Electron desktop workspace for coordinating coding agents. The product is task-first. It stores the goal, agent runs, handoff text, evidence, approval, and exportable result in one workspace.

Orava is a GUI and orchestration layer. It does not implement a model. It launches the user’s installed agent CLIs through adapters in `src/agent-host/`.

## Non-negotiable engineering rules

### Security

- Keep `sandbox: true`, `contextIsolation: true`, and `nodeIntegration: false` on every renderer window.
- Expose narrow typed methods through `contextBridge`. Never expose `ipcRenderer`, Node APIs, filesystem APIs, or child-process APIs to the renderer.
- Treat every renderer action as untrusted. Validate it in `src/shared/contracts.ts` and again at the main-process boundary.
- Keep agent processes in the utility host. The renderer must never spawn a process.
- Use `shell: false` for child processes. Do not turn user input into a command string.
- Block external navigation, arbitrary new windows, and web permission requests by default.
- Store project data locally unless the user explicitly invokes an external agent provider. Explain provider data flow in UI copy.

### Performance

- Never perform synchronous filesystem, network, or child-process work in the Electron main process.
- Stream agent events incrementally. Keep the renderer responsive while a run is active.
- Prefer `transform` and `opacity` for motion. Do not animate layout properties.
- Keep the initial renderer light. Lazy-load future diff, terminal, browser, and document viewers.
- Measure changes in the Chromium Performance panel before calling an optimization complete.

### UI

- Use the design tokens in `src/renderer/src/styles/tokens.css` for colors, type, spacing, radii, and timing.
- Design loading, empty, error, hover, focus, active, selected, disabled, busy, waiting, and running states.
- Check light and dark themes, narrow and wide windows, keyboard focus, reduced motion, and long lists.
- Keep the sidebar quiet and dense. Use a single glide highlight for row hover. Do not add per-row hover fills.
- Use Hugeicons with stroke width 1.9. Use the Orava mark only for brand identity.
- Put visible copy in both locale catalogs under `src/shared/locales/`.
- Keep the current sentence-case, factual copy style. Avoid decorative gradients and noisy badges.

### Architecture

- Shared contracts belong in `src/shared/`.
- Electron main owns window lifecycle, trusted IPC, dialogs, and host supervision.
- Preload owns only typed bridges.
- Agent host owns task state, persistence, adapters, and process lifecycle.
- Renderer owns interaction and cache views. It is never the source of truth.
- Update documentation when a process boundary, action shape, or persisted object changes.

## License and reuse

Orava is MIT licensed. Keep copyright notices when adapting permissively licensed code. Kettu is a research reference in the ignored `references/` directory. Borrow architecture ideas and interaction patterns only after checking the source license. Do not copy Kettu source files, affectUI files, logo assets, or AGPL code into Orava.

## Definition of done

A change is ready when it has focused code, localized copy, tests for changed domain behavior, no new security boundary, and the relevant checks pass.

```text
npm run typecheck
npm test
npm run architecture:check
npm run build
```

UI work also needs a running-app check in light and dark themes at narrow and wide sizes.

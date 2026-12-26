import { readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { parse } from 'smol-toml'
import { isEffort, type Effort, modelId, type Catalog, type Catalogs } from '../shared/contracts'

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}
function read(catalog: Catalog, file: string) {
  try {
    const stat = statSync(file)
    if (!stat.isFile() || stat.size > 8 * 1024 * 1024) throw Error()
    const text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
    return record(file.endsWith('.toml') ? parse(text) : JSON.parse(text))
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') catalog.warning = true
    return {}
  }
}

export function discover(
  codexDir = process.env.CODEX_HOME || join(homedir(), '.codex'),
  claudeDir = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'),
  env: NodeJS.ProcessEnv = process.env,
): Catalogs {
  const codex: Catalog = { models: [], warning: false }
  const claude: Catalog = { models: [], warning: false }
  function add(c: Catalog, id: unknown, source: 'configured' | 'cached' = 'configured') {
    if (
      !modelId(id) ||
      id === 'auto' ||
      c.models.length >= 256 ||
      c.models.some((m) => m.id === id)
    )
      return
    c.models.push({ id, source, efforts: [] })
  }
  const config = read(codex, join(codexDir, 'config.toml'))
  const cache = read(codex, join(codexDir, 'models_cache.json'))
  if (modelId(config.model)) codex.defaultId = config.model
  add(codex, config.model)
  if (Array.isArray(cache.models))
    for (const item of cache.models) {
      const m = record(item)
      if (m.visibility && m.visibility !== 'list') continue
      add(codex, m.slug, 'cached')
      const entry = codex.models.find((x) => x.id === m.slug)
      if (!entry) continue
      if (Array.isArray(m.supported_reasoning_levels)) {
        entry.efforts = [
          ...new Set(
            m.supported_reasoning_levels.map((l) => record(l).effort ?? l).filter(isEffort),
          ),
        ]
      }
      if (isEffort(m.default_reasoning_level) && entry.efforts.includes(m.default_reasoning_level))
        entry.defaultEffort = m.default_reasoning_level
    }
  const configured = codex.models.find((m) => m.id === codex.defaultId)
  if (configured && isEffort(config.model_reasoning_effort)) {
    configured.defaultEffort = config.model_reasoning_effort
    if (!configured.efforts.length) configured.efforts = [configured.defaultEffort]
  }
  const settings = read(claude, join(claudeDir, 'settings.json'))
  const vars = record(settings.env)
  const preferred = [env.ANTHROPIC_MODEL, vars.ANTHROPIC_MODEL, settings.model].find(modelId)
  claude.defaultId = preferred
  add(claude, preferred)
  add(claude, settings.model)
  for (const map of [vars, env])
    for (const key of Object.keys(map)) {
      if (
        /^ANTHROPIC_(DEFAULT_[A-Z0-9]+_)?MODEL$/.test(key) ||
        key === 'CLAUDE_CODE_SUBAGENT_MODEL'
      )
        add(claude, map[key])
    }
  if (Array.isArray(settings.availableModels))
    for (const id of settings.availableModels) add(claude, id)
  // Per-model overrides may outlive the provider that supplied a model.
  if (!claude.models.length)
    for (const id of Object.keys(record(settings.modelSettings))) add(claude, id, 'cached')
  const overrides = record(settings.modelSettings)
  const cliLevels: Effort[] = ['low', 'medium', 'high', 'xhigh', 'max']
  for (const m of claude.models) {
    const override = record(overrides[m.id] ?? overrides[m.id.replace(/\[\d+[mk]\]$/i, '')])
    const level =
      env.CLAUDE_CODE_EFFORT_LEVEL ??
      vars.CLAUDE_CODE_EFFORT_LEVEL ??
      override.effortLevel ??
      settings.effortLevel
    m.efforts = cliLevels
    if (isEffort(level) && cliLevels.includes(level)) m.defaultEffort = level
  }
  return { codex, claude }
}

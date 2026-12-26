import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { discover } from '../src/agent-host/models'
import { flags } from '../src/agent-host/connectors'
import { offered, modelId, valid, type Action } from '../src/shared/contracts'

test('only configured and visible model IDs cross the host boundary', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'orava-models-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const load = () => discover(root, root, {})
  assert.deepEqual(load().codex.models, [])
  writeFileSync(join(root, 'config.toml'), "model = 'local-a'\n[other]\nmodel = 'unrelated'")
  writeFileSync(
    join(root, 'models_cache.json'),
    JSON.stringify({
      models: [
        { slug: 'local-a' },
        { slug: 'hidden', visibility: 'hide' },
        { slug: 'cached-b', visibility: 'list', instructions: 'private' },
      ],
    }),
  )
  writeFileSync(
    join(root, 'settings.json'),
    JSON.stringify({
      env: {
        ANTHROPIC_MODEL: 'custom[1M]',
        ANTHROPIC_DEFAULT_OPUS_MODEL: 'custom[1M]',
        ANTHROPIC_DEFAULT_HAIKU_MODEL: 'small',
        ANTHROPIC_AUTH_TOKEN: 'private',
      },
    }),
  )
  const result = load()
  assert.deepEqual(
    result.codex.models.map((m) => m.id),
    ['local-a', 'cached-b'],
  )
  assert.deepEqual(
    result.claude.models.map((m) => m.id),
    ['custom[1M]', 'small'],
  )
  assert.equal(JSON.stringify(result).includes('private'), false)
  assert.equal(offered(result.codex, 'small'), false)
  assert.equal(offered(result.claude, 'auto'), true)
  assert.equal(modelId('--other'), false)
  writeFileSync(join(root, 'settings.json'), '{')
  assert.equal(load().claude.warning, true)
  assert.equal(load().claude.models.length, 0)
})
test('limits reasoning choices to the active model and forwards explicit overrides only', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'orava-levels-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  writeFileSync(join(root, 'config.toml'), "model='local'\nmodel_reasoning_effort='high'")
  writeFileSync(
    join(root, 'models_cache.json'),
    JSON.stringify({
      models: [
        {
          slug: 'local',
          default_reasoning_level: 'low',
          supported_reasoning_levels: [{ effort: 'high' }, 'low', 'low', 'bad'],
        },
        { slug: 'other' },
      ],
    }),
  )
  writeFileSync(
    join(root, 'settings.json'),
    JSON.stringify({ model: 'local[1M]', modelSettings: { local: { effortLevel: 'medium' } } }),
  )
  const { codex, claude } = discover(root, root, {})
  assert.deepEqual(codex.models[0].efforts, ['high', 'low'])
  assert.equal(codex.models[0].defaultEffort, 'high')
  assert.equal(claude.models[0].defaultEffort, 'medium')
  assert.equal(offered(codex, 'auto', 'high'), true)
  assert.equal(offered(codex, 'other', 'high'), false)
  assert.equal(offered(claude, 'auto', 'persistent'), false)
  assert.equal(
    valid({
      kind: 'continue',
      id: 'a',
      input: 'x',
      agent: 'codex',
      effort: 'unknown',
    } as unknown as Action),
    false,
  )
  assert.deepEqual(flags('codex', 'local', 'low').slice(-5), [
    '--model',
    'local',
    '--effort',
    'low',
    '-',
  ])
  assert.deepEqual(flags('claude', 'auto', 'medium').slice(-2), ['--effort', 'medium'])
  assert.equal(flags('codex', 'auto').includes('--effort'), false)
})

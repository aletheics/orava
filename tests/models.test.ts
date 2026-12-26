import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { discover } from '../src/agent-host/models'
import { offered, modelId } from '../src/shared/contracts'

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

import assert from 'node:assert/strict'
import test from 'node:test'
import { nextAgent, phase, valid, type Task } from '../src/shared/contracts'
import { detect } from '../src/agent-host/connectors'

const task = (mode: Task['mode'] = 'solo'): Task => ({
  id: 'test',
  goal: 'codex',
  folder: 'codex',
  mode,
  created: 1,
  runs: [
    { agent: 'codex', input: 'codex', output: 'ok', state: 'done', start: 1, end: 2, tools: [] },
  ],
})

test('a completed solo run waits for review', () => assert.equal(phase(task()), 'waiting'))
test('a review task hands off after its first run', () =>
  assert.equal(phase(task('review')), 'handoff'))
test('approval is the terminal state', () =>
  assert.equal(phase({ ...task(), approved: 2 }), 'complete'))
test('agent handoff alternates between Codex and Claude', () => {
  assert.equal(nextAgent('codex'), 'claude')
  assert.equal(nextAgent('claude'), 'codex')
})
test('invalid actions do not cross the IPC boundary', () => {
  assert.equal(
    valid({ kind: 'start', goal: '', folder: 'codex', mode: 'solo', agent: 'codex' }),
    false,
  )
  assert.equal(valid({ kind: 'continue', id: 'a', input: 'ok', agent: 'codex' }), true)
  assert.equal(valid({ kind: 'approve', id: 'a' }), true)
})

test('retired connector is rejected', () => {
  assert.equal(
    valid({
      kind: 'continue',
      id: 'a',
      input: 'ok',
      agent: 'demo',
    } as unknown as import('../src/shared/contracts').Action),
    false,
  )
})

test('installed Windows Claude Code uses its native executable', () => {
  if (process.platform !== 'win32') return
  const previous = process.env.ORAVA_CLAUDE_PATH
  delete process.env.ORAVA_CLAUDE_PATH
  try {
    const command = detect('claude')
    assert.ok(command)
    assert.match(command.file, /[\\/]claude\.exe$/i)
  } finally {
    if (previous === undefined) delete process.env.ORAVA_CLAUDE_PATH
    else process.env.ORAVA_CLAUDE_PATH = previous
  }
})

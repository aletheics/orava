import assert from 'node:assert/strict'
import test from 'node:test'
import { nextAgent, phase, valid, type Task } from '../src/shared/contracts'

const task = (mode: Task['mode'] = 'solo'): Task => ({
  id: 'test', goal: 'demo', folder: 'demo', mode, created: 1,
  runs: [{ agent: 'demo', input: 'demo', output: 'ok', state: 'done', start: 1, end: 2, tools: [] }]
})

test('a completed solo run waits for review', () => assert.equal(phase(task()), 'waiting'))
test('a review task hands off after its first run', () => assert.equal(phase(task('review')), 'handoff'))
test('approval is the terminal state', () => assert.equal(phase({ ...task(), approved: 2 }), 'complete'))
test('agent handoff alternates between Codex and Claude', () => {
  assert.equal(nextAgent('codex'), 'claude')
  assert.equal(nextAgent('claude'), 'codex')
})
test('invalid actions do not cross the IPC boundary', () => {
  assert.equal(valid({ kind: 'start', goal: '', folder: 'demo', mode: 'solo', agent: 'demo' }), false)
  assert.equal(valid({ kind: 'continue', id: 'a', input: 'ok', agent: 'demo' }), true)
  assert.equal(valid({ kind: 'approve', id: 'a' }), true)
})

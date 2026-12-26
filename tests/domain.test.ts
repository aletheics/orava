import assert from 'node:assert/strict'
import test from 'node:test'
import {
  recentFirst,
  attachmentError,
  nextAgent,
  phase,
  valid,
  type Task,
} from '../src/shared/contracts'
import { flags } from '../src/agent-host/connectors'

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

test('attachments reject unsafe, duplicate and oversized files', () => {
  assert.equal(attachmentError([{ name: 'a.ts', text: 'const x=1' }]), '')
  assert.equal(
    attachmentError([
      { name: 'a.ts', text: 'x' },
      { name: 'a.ts', text: 'y' },
    ]),
    'fileDuplicate',
  )
  assert.equal(attachmentError([{ name: 'a\u0000.ts', text: 'x' }]), 'fileFormat')
  assert.equal(attachmentError([{ name: 'a.ts', text: 'x'.repeat(128 * 1024 + 1) }]), 'fileSize')
})
test('a completed solo run remains an active conversation', () =>
  assert.equal(phase(task()), 'done'))
test('recent sessions use activity including follow-ups and parallel completions', () => {
  const old = task(),
    fresh = { ...task(), created: 25 }
  old.runs.push({ ...old.runs[0], start: 40, end: 41 })
  assert.deepEqual([fresh, old].sort(recentFirst), [old, fresh])
  const parallel = task('parallel')
  parallel.runs.push({ ...parallel.runs[0], state: 'failed' })
  assert.equal(phase(parallel), 'partial')
  parallel.runs[1].state = 'done'
  assert.equal(phase(parallel), 'done')
})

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

test('edits require an explicit valid mode and cannot be requested for a parallel launch', () => {
  const start = {
    kind: 'start',
    goal: 'x',
    folder: 'project',
    agent: 'codex',
    mode: 'solo',
    permission: 'ask',
  } as const
  assert.equal(valid(start), true)
  assert.equal(valid({ ...start, mode: 'parallel' }), false)
  assert.equal(valid({ ...start, permission: 'all' as never }), false)
  assert.equal(valid({ ...start, mode: 'parallel', permission: 'full' }), false)
  assert.ok(flags('codex', undefined, undefined, 'full').includes('danger-full-access'))
  assert.ok(flags('claude', undefined, undefined, 'full').includes('bypassPermissions'))
  assert.ok(flags('codex', undefined, undefined, 'ask').includes('workspace-write'))
  assert.ok(flags('codex').includes('read-only'))
  assert.ok(flags('claude').includes('Read,Glob,Grep'))
  assert.ok(flags('codex', undefined, undefined, 'edit').includes('workspace-write'))
  const args = flags('claude', undefined, undefined, 'edit')
  assert.ok(args.includes('acceptEdits'))
  assert.ok(args.includes('Read,Glob,Grep,Edit,Write'))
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

import { conversation } from '../src/agent-host/conversation'
test('same-agent follow-ups carry conversation text without crossing provider boundaries', () => {
  const t = task()
  t.runs[0].output = 'earlier reply'
  assert.match(conversation(t, 'codex', 'next'), /earlier reply/)
  assert.equal(conversation(t, 'claude', 'next'), 'next')
  assert.equal(conversation(task('review'), 'codex', 'follow'), 'follow')
  t.runs.push({ ...t.runs[0], agent: 'claude' })
  assert.equal(conversation(t, 'codex', 'after switch'), 'after switch')
  assert.equal(t.runs[0].input, 'codex')
})

import { prepareInput } from '../src/agent-host/connectors'
import { fileInfo, validPick, goalLimit, followUpLimit } from '../src/shared/contracts'
import { existsSync } from 'node:fs'
test('window, folder and project picks reject arbitrary kinds', () => {
  assert.equal(validPick({ kind: 'mention', language: 'en', folder: 'root' }), true)
  assert.equal(validPick({ kind: 'unknown' as never, language: 'en', folder: 'root' }), false)
})
test('photo adapters separate bytes from text and dispose temporary images', () => {
  const photo = {
    name: 'picture.png',
    image: 'image/png',
    text: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
  } as const
  assert.equal(attachmentError([photo]), '')
  assert.equal(attachmentError([{ ...photo, text: 'hello' }]), 'fileFormat')
  assert.equal(fileInfo(photo).bytes, Buffer.from(photo.text, 'base64').length)
  const c = prepareInput({ agent: 'claude' }, 'look', [photo])
  assert.equal(JSON.parse(c.stdin).message.content[0].source.data, photo.text)
  const x = prepareInput({ agent: 'codex' }, 'look', [photo])
  const path = x.args[x.args.indexOf('--image') + 1]
  try {
    assert.ok(existsSync(path))
    assert.equal(x.stdin, 'look')
    assert.equal(x.args.at(-1), '-')
  } finally {
    x.dispose()
  }
  assert.equal(existsSync(path), false)
})

test('side chats use the new goal limit while follow-ups allow longer messages', () => {
  const start = {
    kind: 'start',
    agent: 'codex',
    mode: 'solo',
    folder: 'project',
    goal: 'a'.repeat(goalLimit),
  } as const
  assert.equal(valid(start), true)
  assert.equal(valid({ ...start, goal: start.goal + 'x' }), false)
  const turn = {
    kind: 'continue',
    id: 'task',
    agent: 'codex',
    input: 'a'.repeat(followUpLimit),
  } as const
  assert.equal(valid(turn), true)
  assert.equal(valid({ ...turn, input: turn.input + 'x' }), false)
})

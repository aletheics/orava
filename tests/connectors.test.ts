import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { consume, detect, execute, flags, prepareInput } from '../src/agent-host/connectors'
import type { Agent, Run } from '../src/shared/contracts'

function running(agent: Agent): Run {
  return { agent, state: 'running', start: 1, input: 'test', output: '', tools: [] }
}
const image = {
  name: 'a.png',
  image: 'image/png',
  text: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
} as const

test('detection validates explicit executables and refuses shell wrappers and directories', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'orava-cli-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const wrapper = join(folder, 'codex.cmd')
  writeFileSync(wrapper, '', { mode: 0o700 })
  for (const path of ['codex', folder, wrapper, join(folder, 'missing.exe')]) {
    assert.equal(detect('codex', { ORAVA_CODEX_PATH: path }), undefined)
  }
  assert.deepEqual(detect('claude', { ORAVA_CLAUDE_PATH: process.execPath }), {
    file: process.execPath,
    args: [],
  })
})

test(
  'Windows resolves quoted PATH entries for npm Claude and desktop Codex',
  { skip: process.platform !== 'win32' },
  (t) => {
    const root = mkdtempSync(join(tmpdir(), 'orava cli-'))
    t.after(() => rmSync(root, { recursive: true, force: true }))
    const claude = join(root, 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe')
    const codex = join(root, 'Programs', 'OpenAI', 'Codex', 'bin', 'codex.exe')
    for (const file of [claude, codex]) {
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, '')
    }
    const env = { PATH: '"' + root + '"', LOCALAPPDATA: root, USERPROFILE: root }
    assert.deepEqual(detect('claude', env), { file: claude, args: [] })
    assert.deepEqual(detect('codex', env), { file: codex, args: [] })
  },
)

test('each CLI receives both images and the text payload, including when options are present', () => {
  const files = [image, { name: 'b.txt', text: 'second' }, { ...image, name: 'c.png' }]
  const codex = prepareInput({ agent: 'codex', model: 'local', effort: 'high' }, 'look', files)
  try {
    assert.ok(codex.args.includes('--ephemeral'))
    const images = codex.args.flatMap((arg, i) => (arg === '--image' ? [codex.args[i + 1]] : []))
    assert.equal(images.length, 2)
    assert.notEqual(images[0], images[1])
    for (const path of images) assert.equal(readFileSync(path, 'base64'), image.text)
    assert.equal(codex.args.at(-1), '-')
    assert.ok(codex.args.indexOf('--json') > codex.args.lastIndexOf('--image'))
    assert.ok(codex.stdin.includes('second'))
    assert.equal(codex.stdin.includes(image.text), false)
    const claude = prepareInput({ agent: 'claude' }, 'look', files)
    assert.ok(claude.args.includes('--no-session-persistence'))
    assert.ok(claude.args.includes('--include-partial-messages'))
    assert.deepEqual(claude.args.slice(-2), ['--input-format', 'stream-json'])
    const blocks = JSON.parse(claude.stdin).message.content
    assert.deepEqual(
      blocks.map((b: { type: string }) => b.type),
      ['image', 'image', 'text'],
    )
    assert.equal(blocks[2].text, codex.stdin)
    assert.equal(flags('claude').includes('--input-format'), false)
  } finally {
    codex.dispose()
  }
})

test('Claude streams text immediately, reconciles the final block and ignores hidden reasoning', () => {
  const r = running('claude')
  const stream = (event: object) => consume(r, JSON.stringify({ type: 'stream_event', event }))
  const delta = (text: string) =>
    stream({ type: 'content_block_delta', delta: { type: 'text_delta', text } })
  const assistant = (content: object[]) =>
    consume(r, JSON.stringify({ type: 'assistant', message: { content } }))
  stream({ type: 'message_start' })
  delta('hel')
  assert.equal(r.output, 'hel')
  delta('lo')
  assert.equal(r.output, 'hello')
  stream({ type: 'content_block_delta', delta: { type: 'thinking_delta', thinking: 'ignore' } })
  assistant([
    { type: 'text', text: 'hello!' },
    { type: 'tool_use', name: 'Read' },
  ])
  assert.equal(r.output, 'hello!')
  assert.deepEqual(r.tools, ['Read'])
  stream({ type: 'message_start' })
  delta('fin')
  assistant([{ type: 'text', text: 'finished' }])
  consume(r, JSON.stringify({ type: 'result', subtype: 'success', result: 'finished' }))
  assert.equal(r.output, 'hello!\n\nfinished')
  assert.equal(r.error, undefined)
})

test('failure events remain distinct from text and tool results', () => {
  const claude = running('claude')
  consume(
    claude,
    JSON.stringify({
      type: 'result',
      subtype: 'error_during_execution',
      errors: ['first', 'next'],
    }),
  )
  assert.equal(claude.error, 'first\nnext')
  assert.equal(claude.output, '')
  const codex = running('codex')
  consume(codex, 'invalid json')
  consume(
    codex,
    JSON.stringify({ type: 'item.completed', item: { type: 'reasoning', text: 'ignore' } }),
  )
  consume(
    codex,
    JSON.stringify({
      type: 'item.completed',
      item: { type: 'command_execution', command: 'read' },
    }),
  )
  consume(codex, JSON.stringify({ type: 'turn.failed', error: { message: 'offline' } }))
  assert.deepEqual(codex.tools, ['read'])
  assert.equal(codex.error, 'offline')
  assert.equal(codex.output, '')
})

function runFixture(script: string) {
  const run = running('codex')
  const changes: string[] = []
  let cancel: () => void
  const finished = new Promise<string | undefined>((resolve) => {
    cancel = execute(
      run,
      tmpdir(),
      { file: process.execPath, args: ['-e', script, '--'] },
      () => {
        changes.push(run.output)
        if (run.output === 'ready') cancel()
      },
      resolve,
      [image],
    )
  })
  return { run, changes, finished }
}

test('fixture subprocesses report terminal failure and recover from a transient error', async () => {
  const retry = 'console.log(JSON.stringify({type:"error", message:"retry"}));'
  const recovered = runFixture(
    retry +
      'console.log(JSON.stringify({type:"item.completed",item:{type:"agent_message",text:"ok"}}))',
  )
  assert.equal(await recovered.finished, undefined)
  assert.deepEqual(recovered.changes, ['ok'])
  const failed = runFixture(retry + 'process.exitCode=1')
  assert.equal(await failed.finished, 'retry')
})

test(
  'cancel removes staged images before the close callback completes',
  { timeout: 8000 },
  async () => {
    const { run, finished } = runFixture(
      [
        'const path=process.argv[process.argv.indexOf("--image")+1]',
        'console.log(JSON.stringify({type:"item.completed",item:{type:"command_execution",command:path}}))',
        'console.log(JSON.stringify({type:"item.completed",item:{type:"agent_message",text:"ready"}}))',
        'setTimeout(()=>{},4000)',
      ].join(';'),
    )
    await finished
    assert.equal(run.output, 'ready')
    assert.equal(run.tools.length, 1)
    assert.equal(existsSync(dirname(run.tools[0])), false)
  },
)

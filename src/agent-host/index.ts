import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import {
  valid,
  phase,
  nextAgent,
  type Agent,
  type Task,
  type Run,
  type Action,
} from '../shared/contracts'
import { detect, execute } from './connectors'
const port = process.parentPort
const db = new DatabaseSync(join(process.argv[2], 'workspace.sqlite'))
db.exec(
  'CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, body TEXT NOT NULL); CREATE TABLE IF NOT EXISTS projects (path TEXT PRIMARY KEY)',
)
const save = db.prepare('INSERT OR REPLACE INTO tasks VALUES (?,?)')
const tasks: Task[] = db
  .prepare('SELECT body FROM tasks')
  .all()
  .map((r) => JSON.parse(String(r.body)))
  .sort((a, b) => b.created - a.created)
const projects = db
  .prepare('SELECT path FROM projects ORDER BY rowid DESC')
  .all()
  .map((r) => String(r.path))
const live = new Map<Run, () => void>()
let commands = { codex: detect('codex'), claude: detect('claude') }
const persist = (t: Task) => save.run(t.id, JSON.stringify(t))
for (const t of tasks)
  for (const r of t.runs)
    if (r.state === 'running') {
      r.state = 'stopped'
      r.end = Date.now()
      persist(t)
    }
function publish() {
  port.postMessage({
    state: {
      tasks,
      projects,
      available: { demo: true, codex: !!commands.codex, claude: !!commands.claude },
    },
  })
}
let timer: NodeJS.Timeout | undefined
function schedule() {
  timer ??= setTimeout(() => {
    timer = undefined
    for (const t of tasks) if (phase(t) === 'running') persist(t)
    publish()
  }, 120)
}
function stop(t: Task) {
  for (const run of t.runs)
    if (run.state === 'running') {
      run.state = 'stopped'
      run.end = Date.now()
      live.get(run)?.()
      live.delete(run)
    }
  persist(t)
}
function launch(t: Task, agent: Agent, input: string) {
  const r: Run = { agent, input, output: '', start: Date.now(), state: 'running', tools: [] }
  t.runs.push(r)
  persist(t)
  function finish(error?: string) {
    if (r.state !== 'running') return
    r.error = error
    r.state = error ? 'failed' : 'done'
    r.end = Date.now()
    live.delete(r)
    persist(t)
    publish()
  }
  if (agent === 'demo') {
    const en = process.env.LANG?.startsWith('en') || !/[\u3400-\u9fff]/.test(input)
    const initial = t.runs.length === 1
    const demo = setTimeout(
      () => {
        r.output = en
          ? initial
            ? 'Example plan · Reproduce the issue, isolate the smallest change, then compare results.\n\nSend the acceptance criteria to a second reviewer.'
            : 'Example review · Add a regression case for empty input and record the expected output.'
          : initial
            ? '示例方案 · 先复现问题，再缩小改动范围，最后对比修改前后的行为。\n\n建议将验收条件交给另一位审阅者。'
            : '示例复核 · 补充空输入的回归用例，并记录预期输出。'
        finish()
      },
      initial ? 900 : 1450,
    )
    live.set(r, () => clearTimeout(demo))
    return
  }
  const cmd = commands[agent]
  if (!cmd) return finish('CLI unavailable')
  try {
    live.set(r, execute(r, t.folder, cmd, schedule, finish))
  } catch (e) {
    finish(String(e))
  }
}
function dispatch(a: Action | { kind: 'add'; folder: string }) {
  if (a.kind === 'add') {
    db.prepare('INSERT OR REPLACE INTO projects VALUES (?)').run(a.folder)
    const i = projects.indexOf(a.folder)
    if (i >= 0) projects.splice(i, 1)
    projects.unshift(a.folder)
    return
  }
  if (!valid(a)) return 'invalid'
  if (a.kind === 'sync') {
    commands = { codex: detect('codex'), claude: detect('claude') }
    return
  }
  if (a.kind === 'folder' || a.kind === 'export') return 'invalid'
  if (a.kind === 'start') {
    if (a.agent !== 'demo' && !projects.includes(a.folder)) return 'invalid'
    if (
      a.agent !== 'demo' &&
      (!commands[a.agent] || (a.mode === 'parallel' && (!commands.codex || !commands.claude)))
    )
      return 'missing'
    const t: Task = {
      goal: a.goal,
      folder: a.agent === 'demo' ? 'demo' : a.folder,
      mode: a.mode,
      id: randomUUID(),
      created: Date.now(),
      runs: [],
    }
    tasks.unshift(t)
    launch(t, a.agent, t.goal)
    if (t.mode === 'parallel') launch(t, nextAgent(a.agent), t.goal)
    return
  }
  if (!('id' in a)) return 'invalid'
  const t = tasks.find((t) => t.id === a.id)
  if (!t || t.approved) return 'invalid'
  if (a.kind === 'stop') {
    stop(t)
    return
  }
  if (phase(t) === 'running') return 'invalid'
  if (a.kind === 'approve' && phase(t) === 'waiting') {
    t.approved = Date.now()
    persist(t)
    return
  }
  if (a.kind === 'continue' && (t.folder === 'demo') === (a.agent === 'demo')) {
    if (a.agent !== 'demo' && (!projects.includes(t.folder) || !commands[a.agent])) return 'missing'
    launch(t, a.agent, a.input)
    return
  }
  return 'invalid'
}
port.on('message', ({ data }) => {
  if (data.kind === 'shutdown') {
    for (const t of tasks) if (phase(t) === 'running') stop(t)
    db.close()
    process.exit(0)
  }
  try {
    const error = dispatch(data.action)
    publish()
    port.postMessage({ seq: data.seq, error })
  } catch {
    port.postMessage({ seq: data.seq, error: 'hostError' })
  }
})

import { conversation } from './conversation'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import {
  agents,
  offered,
  type Catalogs,
  type RunSettings,
  fileInfo,
  type Attachment,
  valid,
  phase,
  nextAgent,
  type Task,
  type Run,
  type Action,
} from '../shared/contracts'
import { detect, execute } from './connectors'
import { discover } from './models'
let catalogs: Catalogs | undefined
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
  .filter((t: Task) => t.runs.length && t.runs.every((r) => agents.includes(r.agent)))
  .sort((a, b) => b.created - a.created)
const projects = db
  .prepare('SELECT path FROM projects ORDER BY rowid DESC')
  .all()
  .map((r) => String(r.path))
const live = new Map<Run, () => void>()
let shuttingDown = false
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
      catalogs,
      available: { codex: !!commands.codex, claude: !!commands.claude },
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
    }
  persist(t)
}
function launch(
  t: Task,
  { agent, model, effort, permission = 'readonly' }: RunSettings,
  input: string,
  attachments: Attachment[] = [],
) {
  const r: Run = {
    agent,
    model,
    effort,
    permission,
    input,
    files: attachments.map(fileInfo),
    output: '',
    start: Date.now(),
    state: 'running',
    tools: [],
  }
  const prompt = t.mode === 'parallel' && t.runs.length < 2 ? input : conversation(t, agent, input)
  t.runs.push(r)
  persist(t)
  function finish(error?: string) {
    live.delete(r)
    if (shuttingDown && !live.size) process.exit(0)
    if (r.state !== 'running') return
    r.error = error
    r.state = error ? 'failed' : 'done'
    r.end = Date.now()
    persist(t)
    publish()
  }
  const cmd = commands[agent]
  if (!cmd) return finish('CLI unavailable')
  try {
    live.set(r, execute(r, t.folder, cmd, schedule, finish, attachments, prompt))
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
    catalogs = discover()
    commands = { codex: detect('codex'), claude: detect('claude') }
    return
  }
  if (a.kind === 'folder' || a.kind === 'export') return 'invalid'
  if (
    (a.kind === 'start' || a.kind === 'continue') &&
    (!catalogs || !offered(catalogs[a.agent], a.model, a.effort))
  )
    return 'modelGone'
  if (a.kind === 'start') {
    if (!projects.includes(a.folder)) return 'invalid'
    if (!commands[a.agent] || (a.mode === 'parallel' && (!commands.codex || !commands.claude)))
      return 'missing'
    const t: Task = {
      goal: a.goal,
      folder: a.folder,
      mode: a.mode,
      id: randomUUID(),
      created: Date.now(),
      runs: [],
    }
    tasks.unshift(t)
    launch(t, a, t.goal, a.attachments)
    if (t.mode === 'parallel') launch(t, { agent: nextAgent(a.agent) }, t.goal, a.attachments)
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
  if (a.kind === 'continue') {
    if (!projects.includes(t.folder) || !commands[a.agent]) return 'missing'
    launch(t, a, a.input, a.attachments)
    return
  }
  return 'invalid'
}
port.on('message', ({ data }) => {
  if (shuttingDown) return
  if (data.kind === 'shutdown') {
    shuttingDown = true
    clearTimeout(timer)
    for (const t of tasks) if (phase(t) === 'running') stop(t)
    db.close()
    // Let child close handlers clean up image files and finish tree termination.
    if (!live.size) process.exit(0)
    return
  }
  try {
    const error = dispatch(data.action)
    publish()
    port.postMessage({ seq: data.seq, error })
  } catch {
    port.postMessage({ seq: data.seq, error: 'hostError' })
  }
})

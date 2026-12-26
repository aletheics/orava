// Run after npm run build. Only --live contacts a provider and may incur charges.
// node tests/live.cjs [--packaged] [--live [codex|claude]]
const assert = require('node:assert/strict')
const { randomBytes, randomInt } = require('node:crypto')
const { mkdtempSync, mkdirSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const path = require('node:path')
const { DatabaseSync } = require('node:sqlite')
const { _electron } = require('playwright-core')

const providers = ['codex', 'claude']
const palette = ['red', 'green', 'blue', 'yellow', 'white', 'black']

async function sample(page) {
  const token = randomBytes(8).toString('hex')
  const colors = [...palette]
  const stripes = Array.from({ length: 3 }, () => colors.splice(randomInt(colors.length), 1)[0])
  const image = await page.evaluate((colors) => {
    const canvas = document.createElement('canvas')
    canvas.width = 360
    canvas.height = 180
    const ctx = canvas.getContext('2d')
    colors.forEach((color, i) => {
      ctx.fillStyle = color
      ctx.fillRect(i * 120, 0, 120, canvas.height)
    })
    return canvas.toDataURL('image/png').split(',')[1]
  }, stripes)
  return {
    expected: [token, ...stripes].join(' '),
    attachments: [
      { name: 'word.txt', text: token },
      { name: 'stripes.png', text: image, image: 'image/png' },
    ],
  }
}

// Exercise the file picker, confirmation dialog and read-only comparison in the UI.
async function compare(page, goal, attachments) {
  const mode = page.locator('.segments button').nth(1)
  await mode.click()
  assert.equal(await mode.getAttribute('aria-pressed'), 'true')
  await page.locator('.composer textarea').fill(goal)
  await page.locator('.composer input[type="file"]').setInputFiles(
    attachments.map(({ name, image, text }) => ({
      name,
      mimeType: image || 'text/plain',
      buffer: Buffer.from(text, image ? 'base64' : 'utf8'),
    })),
  )
  await page.locator('.composer .fileChip').nth(1).waitFor()
  await page.locator('.composer .send').click()
  await page.locator('.dialog .fileChip').nth(1).waitFor()
  await page.locator('.dialog .primary').click()
  await page.locator('.taskHead .status:not(.running)').waitFor({ timeout: 100000 })
  const snapshot = await dispatch(page, { kind: 'sync' })
  const task = snapshot.tasks?.find((task) => task.goal === goal)
  assert.equal(task?.mode, 'parallel')
  assert.equal(await page.locator('.outputs article').count(), 2)
  return { runs: task.runs }
}

// Single-provider checks use the typed read-only action directly.
async function dispatch(page, action) {
  return page.evaluate(async (action) => {
    const api = window.orava
    let id, timer, unsubscribe
    const finished = new Promise((resolve) => {
      unsubscribe = api.subscribe((snapshot) => {
        if (action.kind === 'sync') {
          resolve({
            available: snapshot.available,
            projects: snapshot.projects,
            tasks: snapshot.tasks,
          })
          return
        }
        const task = snapshot.tasks.find((item) => item.goal === action.goal)
        if (!task) return
        id = task.id
        if (task.runs.length && task.runs.every((run) => run.state !== 'running')) {
          resolve({ runs: task.runs })
        }
      })
      timer = setTimeout(() => resolve({ timedOut: true }), action.kind === 'sync' ? 15000 : 100000)
    })
    try {
      const result = await Promise.race([
        api.send(action).then((error) => (error ? { error } : finished)),
        finished,
      ])
      if (result.timedOut && id) await api.send({ kind: 'stop', id })
      return result
    } finally {
      clearTimeout(timer)
      unsubscribe()
    }
  }, action)
}

// Keep provider diagnostics local. Never print arbitrary CLI output or config.
function category(error = '') {
  if (/quota|credit|balance|billing|rate.?limit|429/i.test(error)) return 'quota or rate limit'
  if (/login|log in|sign.?in|authenticat|credentials?|401|api.?key/i.test(error))
    return 'authentication required'
  if (/403|denied|forbidden|permission/i.test(error)) return 'access denied'
  if (/network|connect|dns|fetch|econn|enotfound|timed out/i.test(error)) return 'connection failed'
  if (/model/i.test(error)) return 'model unavailable'
  if (/image|vision|media.?type/i.test(error)) return 'image input failed'
  if (/unknown option|unrecognized|unexpected argument/i.test(error))
    return 'unexpected CLI argument'
  return 'agent failed'
}

async function main() {
  const args = process.argv.slice(2)
  const packaged = args[0] === '--packaged'
  if (packaged) args.shift()
  const [flag, only, ...extra] = args
  if (extra.length || (only && !providers.includes(only)) || (flag && flag !== '--live')) {
    throw new Error('Usage: node tests/live.cjs [--packaged] [--live [codex|claude]]')
  }
  const root = mkdtempSync(path.join(tmpdir(), 'orava-live-'))
  const home = path.join(root, 'home')
  const project = path.join(root, 'project')
  let app
  try {
    mkdirSync(home)
    mkdirSync(project)
    const db = new DatabaseSync(path.join(home, 'workspace.sqlite'))
    try {
      db.exec('CREATE TABLE projects (path TEXT PRIMARY KEY)')
      db.prepare('INSERT INTO projects VALUES (?)').run(project)
    } finally {
      db.close()
    }
    app = await _electron.launch({
      executablePath: packaged
        ? path.resolve(__dirname, '../dist/win-unpacked/Orava.exe')
        : require('electron'),
      cwd: root,
      args: [
        ...(packaged ? [] : [path.resolve(__dirname, '../out/main/index.js')]),
        '--user-data-dir=' + home,
      ],
      env: {
        ...process.env,
        ELECTRON_RENDERER_URL: '',
        ORAVA_HOME: home,
        PWD: root,
        INIT_CWD: root,
      },
      timeout: 15000,
    })
    const isolated = await app.evaluate(
      ({ app }, expected) =>
        app.getPath('userData') === expected.home && app.isPackaged === expected.packaged,
      { home, packaged },
    )
    assert.ok(isolated, 'Expected an isolated Orava profile and the selected build')
    const page = await app.firstWindow({ timeout: 15000 })
    page.setDefaultTimeout(10000)
    await page.locator('.composerTools').waitFor({ timeout: 15000 })
    const state = await dispatch(page, { kind: 'sync' })
    assert.ok(
      state.projects?.length === 1 && state.projects[0] === project,
      'Expected only the temporary project',
    )
    const requested = only ? [only] : providers
    const installed = requested.filter((agent) => state.available[agent])
    for (const agent of requested) {
      console.log(agent, state.available[agent] ? 'detected' : 'unavailable')
    }
    if (flag !== '--live') {
      console.log('Detection only. Use --live to send synthetic samples to the detected providers.')
      return
    }
    if (installed.length !== requested.length) process.exitCode = 1
    if (!installed.length) return

    const { expected, attachments } = await sample(page)
    const goal =
      'Use only the two supplied attachments. Do not run tools, read files or access the network. Reply on one line with the word from word.txt followed by the English names of the three vertical stripes in the supplied image from left to right. Use spaces and no other words. Possible colors are red, green, blue, yellow, white and black.'
    const result =
      installed.length === 2
        ? await compare(page, goal, attachments)
        : await dispatch(page, {
            kind: 'start',
            goal,
            folder: project,
            permission: 'readonly',
            mode: 'solo',
            agent: installed[0],
            attachments,
          })
    if (result.timedOut) throw new Error('Live run timed out')
    if (result.error) throw new Error('Orava rejected live run (' + result.error + ')')
    assert.equal(result.runs.length, installed.length)
    for (const agent of installed) {
      const run = result.runs.find((item) => item.agent === agent)
      const output = run?.output
        .toLowerCase()
        .match(/[a-z0-9]+/g)
        ?.join(' ')
      const problem = !run
        ? 'missing run'
        : run.permission !== 'readonly'
          ? 'unexpected permission'
          : run.state !== 'done'
            ? category(run.error || run.output)
            : output !== expected
              ? 'text or image answer mismatch'
              : undefined
      if (problem) {
        console.error(agent, problem)
        process.exitCode = 1
        continue
      }
      assert.deepEqual(
        run.files,
        attachments.map(({ name, text, image }) => ({
          name,
          bytes: Buffer.byteLength(text, image ? 'base64' : 'utf8'),
        })),
      )
      console.log(agent, 'read-only text and image check passed, recorded events', run.tools.length)
    }
  } finally {
    try {
      if (app) await app.close()
    } finally {
      rmSync(root, { recursive: true, force: true, maxRetries: 6 })
    }
  }
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})

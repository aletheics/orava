// Offline check of task recovery, review and export in a fresh Electron profile.
const assert = require('node:assert/strict')
const { mkdtempSync, readFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')
const { DatabaseSync } = require('node:sqlite')
const { _electron } = require('playwright-core')

function seed(home) {
  const db = new DatabaseSync(join(home, 'workspace.sqlite'))
  try {
    db.exec(
      'CREATE TABLE tasks (id TEXT PRIMARY KEY, body TEXT NOT NULL); CREATE TABLE projects (path TEXT PRIMARY KEY)',
    )
    db.prepare('INSERT INTO projects VALUES (?)').run(home)
    const save = db.prepare('INSERT INTO tasks VALUES (?, ?)')
    const first = {
      agent: 'codex',
      state: 'done',
      input: 'Draft',
      output: 'Draft result',
      start: 10,
      end: 20,
      tools: [],
      permission: 'readonly',
      files: [{ name: 'sample.txt', bytes: 9 }],
    }
    const review = {
      id: 'review-test',
      created: 10,
      folder: home,
      mode: 'review',
      goal: 'Review fixture',
      runs: [
        first,
        {
          agent: 'claude',
          state: 'done',
          input: 'Review',
          output: 'Checked',
          start: 30,
          end: 40,
          tools: [],
          permission: 'readonly',
        },
      ],
    }
    const interrupted = {
      id: 'recovery-test',
      created: 50,
      folder: home,
      mode: 'solo',
      goal: 'Interrupted fixture',
      runs: [
        {
          agent: 'codex',
          state: 'running',
          input: 'Interrupted fixture',
          output: 'Partial reply',
          start: 50,
          tools: [],
        },
      ],
    }
    for (const task of [review, interrupted]) save.run(task.id, JSON.stringify(task))
  } finally {
    db.close()
  }
}

async function launch(home, check) {
  const app = await _electron.launch({
    executablePath: require('electron'),
    args: [resolve(__dirname, '../out/main/index.js'), '--user-data-dir=' + home],
    env: {
      ...process.env,
      ELECTRON_RENDERER_URL: '',
      ORAVA_HOME: home,
      CODEX_HOME: home,
      CLAUDE_CONFIG_DIR: home,
      ORAVA_CODEX_PATH: join(home, 'unavailable-codex'),
      ORAVA_CLAUDE_PATH: join(home, 'unavailable-claude'),
    },
    timeout: 15000,
  })
  try {
    const page = await app.firstWindow({ timeout: 15000 })
    page.setDefaultTimeout(8000)
    await page.locator('.composerTools').waitFor()
    await check(app, page)
  } finally {
    await app.close()
  }
}

async function openTask(page, title, state) {
  await page.locator('.projectGroup .sessionRow').filter({ hasText: title }).click()
  await page.locator('.taskHead .status.' + state).waitFor()
}

async function main() {
  const home = mkdtempSync(join(tmpdir(), 'orava-smoke-'))
  const file = join(home, 'review.json')
  try {
    seed(home)
    await launch(home, async (_app, page) => {
      await openTask(page, 'Interrupted fixture', 'stopped')
      assert.equal(await page.locator('.outputs article pre').first().innerText(), 'Partial reply')
      await openTask(page, 'Review fixture', 'waiting')
      await page.locator('.approval button').click()
      await page.locator('.taskHead .status.complete').waitFor()
      assert.equal(await page.locator('.composer.follow').count(), 0)
    })
    await launch(home, async (app, page) => {
      await openTask(page, 'Review fixture', 'complete')
      assert.equal(await page.locator('.approval').count(), 0)
      await app.evaluate(({ dialog }, filePath) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath })
      }, file)
      const result = await page.evaluate(() =>
        window.orava.send({ kind: 'export', id: 'review-test' }),
      )
      assert.equal(result, 'saved')
      const saved = JSON.parse(readFileSync(file, 'utf8'))
      assert.ok(saved.approved > 0)
      assert.equal(saved.id, 'review-test')
      assert.deepEqual(
        saved.runs.map((r) => r.output),
        ['Draft result', 'Checked'],
      )
      assert.deepEqual(saved.runs[0].files, [{ name: 'sample.txt', bytes: 9 }])
      await openTask(page, 'Interrupted fixture', 'stopped')
    })
    console.log('Electron recovery, review approval, restart and JSON export passed')
  } finally {
    rmSync(home, { recursive: true, force: true, maxRetries: 6 })
  }
}
main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})

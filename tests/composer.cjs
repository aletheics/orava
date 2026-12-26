const { _electron } = require('playwright-core')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const assert = require('node:assert/strict')
const { DatabaseSync } = require('node:sqlite')

async function main() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'orava-ui-'))
  const db = new DatabaseSync(path.join(home, 'workspace.sqlite'))
  db.exec(
    'CREATE TABLE tasks (id TEXT PRIMARY KEY, body TEXT NOT NULL); CREATE TABLE projects (path TEXT PRIMARY KEY)',
  )
  db.prepare('INSERT INTO projects VALUES (?)').run(home)
  for (let index = 0; index < 8; index++) {
    const task = {
      id: String(index),
      folder: home,
      goal: 'Session ' + index,
      mode: 'solo',
      created: index + 1,
      runs: [
        {
          agent: 'codex',
          state: 'done',
          start: index + 1,
          end: index === 0 ? 90 : index + 2,
          tools: [],
          input: 'question',
          output: 'answer',
        },
      ],
    }
    db.prepare('INSERT INTO tasks VALUES (?, ?)').run(task.id, JSON.stringify(task))
  }
  db.close()
  fs.writeFileSync(path.join(home, 'config.toml'), "model='local-test'\n")
  const app = await _electron.launch({
    executablePath: require('electron'),
    args: [path.resolve('out/main/index.js')],
    env: {
      ...process.env,
      ORAVA_HOME: home,
      CODEX_HOME: home,
      CLAUDE_CONFIG_DIR: home,
      ORAVA_CODEX_PATH: process.execPath,
      ORAVA_CLAUDE_PATH: process.execPath,
    },
  })
  try {
    const page = await app.firstWindow()
    page.setDefaultTimeout(7000)
    await page.waitForSelector('.composerTools')
    const editor = page.locator('.composer textarea')
    const pasteImage = async () =>
      editor.evaluate((element) => {
        const data = new DataTransfer()
        const bytes = Uint8Array.from(
          atob(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
          ),
          (c) => c.charCodeAt(0),
        )
        data.items.add(new File([bytes], 'image.png', { type: 'image/png' }))
        element.dispatchEvent(
          new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
        )
      })
    for (const theme of ['light', 'dark']) {
      await page.evaluate((value) => localStorage.setItem('theme', value), theme)
      await page.reload()
      await page.waitForSelector('.composerTools')
      for (const width of [830, 1400]) {
        await page.setViewportSize({ width, height: width === 830 ? 600 : 900 })
        await page.locator('.composerTools > .tool').click()
        await page.locator('.menu .option').first().waitFor()
        assert.ok((await page.locator('.menu .option').count()) >= 7)
        await page.getByText('快捷命令').click()
        assert.equal(await page.locator('.dialog .assetChoice').count(), 5)
        await page.keyboard.press('Escape')
        await page.locator('.composerTools > .tool').click()
        const chooser = page.waitForEvent('filechooser')
        await page.getByText('添加文件或图片').click()
        await (
          await chooser
        ).setFiles({
          name: 'context.txt',
          mimeType: 'text/plain',
          buffer: Buffer.from('selected text'),
        })
        assert.match(await page.locator('.fileChip').innerText(), /context.txt/)
        await page.locator('.fileChip button').click()
        await pasteImage()
        await page.locator('.fileChip button').waitFor()
        await pasteImage()
        await page.locator('.fileChip').nth(1).locator('button').waitFor()
        assert.deepEqual(
          await page
            .locator('.photoTray img')
            .evaluateAll((images) => images.map((img) => img.alt)),
          ['image.png', 'image-2.png'],
        )
        await editor.press('Backspace')
        assert.equal(await page.locator('.fileChip:last-child button:focus').count(), 1)
        await page.keyboard.press('Delete')
        await page.locator('.fileChip').nth(1).waitFor({ state: 'detached' })
        assert.equal(await editor.evaluate((el) => el === document.activeElement), true)
        await page.locator('.fileChip button').click()
        await page.keyboard.press('Escape')
        assert.ok(
          await page
            .locator('.composerTools')
            .evaluate((element) => element.scrollWidth <= element.clientWidth + 2),
        )
      }
    }
    assert.match(await page.locator('.projectGroup .sessionRow').first().innerText(), /Session 0/)
    await page.locator('.projectHead .tool').click()
    assert.equal(await page.locator('.projectGroup .sessionRow').count(), 0)
    await page.locator('.projectHead .tool').click()
    await editor.fill('pending home draft')
    await pasteImage()
    await page.locator('.fileChip button').waitFor()
    await page.locator('.projectGroup .sessionRow').first().click()
    await page.locator('.composer.follow').waitFor()
    await editor.fill('x'.repeat(6001))
    const toggleSide = async () => {
      await page.locator('.composerTools > .tool').click()
      await page.locator('.menu .option').filter({ hasText: '独立旁聊' }).click()
    }
    await toggleSide()
    await page.locator('#message-limit').waitFor()
    assert.equal(await page.locator('.send').isDisabled(), true)
    assert.equal((await editor.inputValue()).length, 6001)
    await toggleSide()
    await page.locator('#message-limit').waitFor({ state: 'detached' })
    assert.equal(await page.locator('.send').isEnabled(), true)
    await editor.fill('separate test chat')
    await toggleSide()
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1 })
    })
    await page.locator('.send').click()
    await page.locator('.taskHead .truncate').filter({ hasText: 'separate test chat' }).waitFor()
    await page.keyboard.press('Control+n')
    await page.locator('.composer:not(.follow) textarea').waitFor()
    assert.equal(await editor.inputValue(), 'pending home draft')
    assert.equal(await page.locator('.photoTray img').getAttribute('alt'), 'image.png')
    assert.equal(await page.locator('.approval').count(), 0)
    console.log('Electron composer, themes, widths, project sessions passed')
  } finally {
    await app.close()
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 6 })
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})

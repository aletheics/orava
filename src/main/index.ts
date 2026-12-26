import { desktopCapturer } from 'electron'
import { isAbsolute, relative } from 'node:path'
import { realpath, readdir } from 'node:fs/promises'
import { validPick, type ContextPick, type ContextResult } from '../shared/contracts'
import { app, BrowserWindow, dialog, ipcMain, session, utilityProcess } from 'electron'
import en from '../shared/locales/en.json'
import zh from '../shared/locales/zh-CN.json'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { writeFile } from 'node:fs/promises'
import { valid, offered, type Action, type Snapshot } from '../shared/contracts'
if (process.env.ORAVA_HOME && !app.isPackaged) app.setPath('userData', process.env.ORAVA_HOME)
const dev = !app.isPackaged && process.env.ELECTRON_RENDERER_URL
const page = dev || pathToFileURL(join(__dirname, '../renderer/index.html')).href
let quitting = false
if (!app.requestSingleInstanceLock()) app.quit()
else
  app.whenReady().then(async () => {
    const icon = app.isPackaged
      ? join(process.resourcesPath, 'icon.png')
      : join(__dirname, '../../build/icon.png')
    const win = new BrowserWindow({
      width: 1440,
      height: 880,
      minWidth: 830,
      minHeight: 600,
      show: false,
      icon,
      title: 'Orava',
      autoHideMenuBar: true,
      titleBarStyle: 'hidden',
      titleBarOverlay:
        process.platform === 'darwin'
          ? false
          : { color: '#00000000', symbolColor: '#888888', height: 42 },
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        preload: join(__dirname, '../preload/index.js'),
      },
    })
    app.on('second-instance', () => {
      if (win.isMinimized()) win.restore()
      win.focus()
    })
    win.removeMenu()
    win.webContents.on('will-navigate', (e) => e.preventDefault())
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) =>
      callback(false),
    )
    session.defaultSession.setPermissionCheckHandler(() => false)
    const host = utilityProcess.fork(join(__dirname, 'host.js'), [app.getPath('userData')], {
      serviceName: 'Orava Agents',
    })
    const pending = new Map<number, (v: string) => void>()
    let sequence = 0,
      dead = false
    let latest: Snapshot | undefined
    host.on('message', (m) => {
      if (m.state) {
        latest = m.state
        if (!win.isDestroyed()) win.webContents.send('orava:state', latest)
      }
      if (m.seq) {
        pending.get(m.seq)?.(m.error || '')
        pending.delete(m.seq)
      }
    })
    host.on('exit', () => {
      dead = true
      for (const done of pending.values()) done('hostError')
      pending.clear()
      if (quitting) app.quit()
      else {
        dialog.showErrorBox('Orava', 'Agent host stopped. Restart Orava.')
        app.quit()
      }
    })
    win.on('close', (e) => {
      if (dead) return
      e.preventDefault()
      if (quitting) return
      quitting = true
      win.hide()
      host.postMessage({ kind: 'shutdown' })
      setTimeout(() => {
        if (!dead) host.kill()
      }, 3500).unref()
    })
    ipcMain.handle('orava:pick', async (e, p: ContextPick): Promise<ContextResult> => {
      if (
        dead ||
        quitting ||
        e.sender !== win.webContents ||
        !e.senderFrame ||
        e.senderFrame !== win.webContents.mainFrame ||
        new URL(e.senderFrame.url).href !== new URL(page).href ||
        !validPick(p)
      )
        return { error: 'invalid' }
      const copy = p.language === 'en' ? en : zh
      try {
        if (p.kind === 'screenshot') {
          const approved = await dialog.showMessageBox(win, {
            type: 'question',
            message: copy.captureConfirm,
            buttons: [copy.decline, copy.chooseWindow],
            cancelId: 0,
            defaultId: 0,
          })
          if (approved.response !== 1) return {}
          const windows = (
            await desktopCapturer.getSources({
              types: ['window'],
              thumbnailSize: { width: 1600, height: 1000 },
            })
          ).filter((w) => w.id !== win.getMediaSourceId() && !w.thumbnail.isEmpty())
          if (!windows.length) return { error: 'noWindow' }
          for (const source of windows) {
            const choice = await dialog.showMessageBox(win, {
              message: copy.captureConfirm,
              detail: source.name.slice(0, 180),
              icon: source.thumbnail.resize({ width: 150 }),
              buttons: [copy.decline, copy.capture, copy.nextWindow],
              defaultId: 0,
              cancelId: 0,
              noLink: true,
            })
            if (choice.response === 0) return {}
            if (choice.response === 1) return { value: source.thumbnail.toPNG().toString('base64') }
          }
          return {}
        }
        if (p.kind === 'mention' && !latest?.projects.includes(p.folder)) return { error: 'choose' }
        const picked = await dialog.showOpenDialog(win, {
          defaultPath: latest?.projects.includes(p.folder) ? p.folder : undefined,
          properties: [p.kind === 'mention' ? 'openFile' : 'openDirectory'],
        })
        if (picked.canceled || !picked.filePaths.length) return {}
        const target = await realpath(picked.filePaths[0])
        if (p.kind === 'mention') {
          const rel = relative(await realpath(p.folder), target)
          if (!rel || isAbsolute(rel) || /^\.\.(?:[\\/]|$)/.test(rel) || /[\r\n]/.test(rel))
            return { error: 'outside' }
          return { value: rel.replaceAll('\\', '/') }
        }
        const names: string[] = []
        const queue = ['']
        let seen = 0
        while (queue.length && names.length < 500 && seen++ < 80) {
          const dir = queue.shift()!
          const entries = await readdir(join(target, dir), { withFileTypes: true })
          for (const entry of entries) {
            if (names.length >= 500) break
            if (
              entry.name.startsWith('.') ||
              entry.name === 'node_modules' ||
              entry.isSymbolicLink()
            )
              continue
            const name = dir + entry.name
            if (entry.isDirectory()) queue.push(name + '/')
            if (entry.isFile() || entry.isDirectory())
              names.push(name + (entry.isDirectory() ? '/' : ''))
          }
        }
        return {
          value: JSON.stringify({
            name: target.split(/[\\/]/).pop() || 'folder',
            items: names,
            limited: !!queue.length || names.length >= 500,
          }),
        }
      } catch {
        return { error: 'pickFailed' }
      }
    })
    ipcMain.handle('orava:action', async (e, a: Action) => {
      if (
        e.sender !== win.webContents ||
        !e.senderFrame ||
        e.senderFrame !== win.webContents.mainFrame ||
        new URL(e.senderFrame.url).href !== new URL(page).href ||
        !valid(a) ||
        dead ||
        quitting
      )
        return 'invalid'
      try {
        if (
          (a.kind === 'start' || a.kind === 'continue') &&
          (!latest || !offered(latest.catalogs[a.agent], a.model, a.effort))
        )
          return 'modelGone'
        const taskId = 'id' in a ? a.id : undefined
        if (a.kind === 'start' || a.kind === 'continue') {
          const folder =
            a.kind === 'start' ? a.folder : latest?.tasks.find((t) => t.id === taskId)?.folder
          if (!folder || !latest?.projects.includes(folder)) return 'invalid'
          if (a.permission !== 'readonly') {
            const copy = a.language === 'en' ? en : zh
            const full = a.permission === 'full'
            const choice = await dialog.showMessageBox(win, {
              type: full ? 'warning' : 'question',
              title: 'Orava',
              message: full ? copy.fullConfirm : copy.askConfirm,
              detail: [
                a.agent === 'codex' ? 'Codex' : 'Claude Code',
                folder,
                full ? copy.fullWarning : copy.trust,
              ].join('\n'),
              buttons: full
                ? [copy.decline, copy.full]
                : [copy.decline, copy.readonly, copy.editOnce],
              defaultId: full ? 0 : 1,
              cancelId: 0,
              noLink: true,
            })
            if (choice.response === 0) return 'editCancelled'
            if (full && choice.response !== 1) return 'invalid'
            if (!full && choice.response === 1) a = { ...a, permission: 'readonly' }
            else if (!full && choice.response !== 2) return 'invalid'
            else a = { ...a, permission: full ? 'full' : 'ask' }
          }
        }
        if (a.kind === 'export') {
          const task = latest?.tasks.find((t) => t.id === taskId)
          if (!task) return 'invalid'
          const save = await dialog.showSaveDialog(win, {
            defaultPath: 'orava-' + task.id.slice(0, 8) + '.json',
            filters: [{ name: 'JSON', extensions: ['json'] }],
          })
          if (save.filePath) await writeFile(save.filePath, JSON.stringify(task, null, 2), 'utf8')
          return save.filePath ? 'saved' : ''
        }
        let action: Action | { kind: 'add'; folder: string } = a
        if (a.kind === 'folder') {
          const picked = await dialog.showOpenDialog(win, { properties: ['openDirectory'] })
          if (!picked.filePaths[0]) return ''
          action = { kind: 'add', folder: picked.filePaths[0] }
        }
        if (dead || quitting) return 'hostError'
        const seq = ++sequence
        return await new Promise<string>((resolve) => {
          pending.set(seq, resolve)
          host.postMessage({ action, seq })
        })
      } catch {
        return 'hostError'
      }
    })
    win.once('ready-to-show', () => win.show())
    await win.loadURL(page)
  })

const { spawn } = require('node:child_process')
const { existsSync } = require('node:fs')
const { join } = require('node:path')

const root = process.cwd()
const electron = require('electron')
if (!existsSync(join(root, 'out/main/index.js'))) throw new Error('Build output is missing')
const child = spawn(electron, [join(root, 'out/main/index.js'), '--no-sandbox'], {
  cwd: root,
  env: { ...process.env, ORAVA_HOME: join(root, '.smoke') },
  stdio: 'ignore',
  windowsHide: true,
})
const timer = setTimeout(() => {
  child.kill()
  console.log('Orava smoke process started')
}, 5000)
child.on('error', (error) => {
  clearTimeout(timer)
  console.error(error)
  process.exitCode = 1
})
child.on('exit', (code, signal) => {
  clearTimeout(timer)
  if (code && signal !== 'SIGTERM') process.exitCode = 1
})

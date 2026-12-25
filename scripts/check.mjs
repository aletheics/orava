import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const required = [
  'package.json',
  'tsconfig.json',
  'electron.vite.config.ts',
  'src/main/index.ts',
  'src/preload/index.ts',
  'src/agent-host/index.ts',
  'src/shared/contracts.ts',
  'src/renderer/App.tsx',
  'src/renderer/styles.css',
  'docs/ARCHITECTURE.md',
  'docs/CONNECTORS.md',
  'docs/ORAVA_STRATEGY.md',
]
const missing = required.filter((file) => !existsSync(join(root, file)))
const gitignore = readFileSync(join(root, '.gitignore'), 'utf8')
if (!gitignore.split(/\r?\n/).includes('references/'))
  missing.push('.gitignore must ignore references/')
if (missing.length) {
  console.error('Orava architecture check failed')
  for (const item of missing) console.error(' - ' + item)
  process.exit(1)
}
console.log(`Orava architecture check passed (${required.length} paths, references ignored)`)

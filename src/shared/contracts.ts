export const agents = ['codex', 'claude'] as const
export type Agent = (typeof agents)[number]
const levels = [
  'none',
  'minimal',
  'low',
  'medium',
  'high',
  'xhigh',
  'max',
  'ultra',
  'persistent',
] as const
export type Effort = (typeof levels)[number]
export const isEffort = (value: unknown): value is Effort => levels.some((level) => level === value)
export interface Model {
  efforts: Effort[]
  defaultEffort?: Effort
  id: string
  source: 'configured' | 'cached'
}
export interface Catalog {
  models: Model[]
  defaultId?: string
  warning: boolean
}
export type Catalogs = Record<Agent, Catalog>
export function modelId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[a-zA-Z0-9][a-zA-Z0-9_.:/+@-]{0,119}(?:\[\d+[mk]\])?$/i.test(value) &&
    !/^sk-/i.test(value)
  )
}
export function selectedModel(catalog: Catalog, model?: string) {
  const id = !model || model === 'auto' ? catalog.defaultId : model
  return catalog.models.find((m) => m.id === id)
}
export function offered(catalog: Catalog, model?: string, effort?: Effort) {
  const entry = selectedModel(catalog, model)
  return (
    (!model || model === 'auto' || !!entry) &&
    (effort === undefined || !!entry?.efforts.includes(effort))
  )
}
export type Mode = 'solo' | 'parallel' | 'review'
export type State = 'running' | 'failed' | 'stopped' | 'done'
export const permissions = ['ask', 'full'] as const
export type Permission = (typeof permissions)[number]
export interface RunSettings {
  permission?: Permission | 'readonly' | 'edit'
  agent: Agent
  model?: string
  effort?: Effort
}
export type PhotoType = 'image/png' | 'image/jpeg' | 'image/webp'
export interface Attachment {
  image?: PhotoType
  name: string
  text: string
}
export interface FileInfo {
  name: string
  bytes: number
}
export const goalLimit = 6000
export const followUpLimit = 60000
export const fileLimit = 6,
  byteLimit = 128 * 1024
export const photoLimit = 12 * 1024 * 1024
export function fileInfo({ name, text, image }: Attachment): FileInfo {
  if (image)
    return {
      name,
      bytes: (text.length / 4) * 3 - (text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0),
    }
  return { name, bytes: new TextEncoder().encode(text).byteLength }
}
export function attachmentError(files: Attachment[]) {
  if (!Array.isArray(files) || files.length > fileLimit) return 'fileCount'
  const names = new Set<string>()
  let bytes = 0,
    photos = 0
  for (const file of files) {
    if (
      !file ||
      typeof file.name !== 'string' ||
      !file.name.trim() ||
      file.name.length > 255 ||
      /[\\/\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(file.name) ||
      typeof file.text !== 'string' ||
      !file.text ||
      /[\u0000-\u0008\u000e-\u001f\u007f]/u.test(file.text)
    )
      return 'fileFormat'
    if (names.has(file.name)) return 'fileDuplicate'
    names.add(file.name)
    if (file.image !== undefined) {
      const signature =
        file.image === 'image/png'
          ? 'iVBORw0KGgo'
          : file.image === 'image/jpeg'
            ? '/9j/'
            : file.image === 'image/webp'
              ? 'UklGR'
              : null
      if (
        !signature ||
        !file.text.startsWith(signature) ||
        file.text.length % 4 !== 0 ||
        file.text.length > photoLimit * 2 ||
        !/^[a-zA-Z0-9+/]+={0,2}$/.test(file.text)
      )
        return 'fileFormat'
      photos += fileInfo(file).bytes
      if (photos > photoLimit) return 'photoSize'
      continue
    }
    if (file.text.length > byteLimit || (bytes += fileInfo(file).bytes) > byteLimit)
      return 'fileSize'
  }
  return ''
}
export interface Run extends RunSettings {
  files?: FileInfo[]
  input: string
  output: string
  state: State
  start: number
  end?: number
  tools: string[]
  error?: string
}
export interface Task {
  id: string
  goal: string
  folder: string
  mode: Mode
  created: number
  runs: Run[]
  approved?: number
}
export interface Snapshot {
  catalogs: Catalogs
  projects: string[]
  tasks: Task[]
  available: Record<Agent, boolean>
}
type RequestSettings = Omit<RunSettings, 'permission'> & {
  permission?: Permission | 'readonly'
  attachments?: Attachment[]
  language?: 'zh-CN' | 'en'
}
export type Action =
  | ({ kind: 'start'; goal: string; folder: string; mode: Mode } & RequestSettings)
  | ({ kind: 'continue'; id: string; input: string } & RequestSettings)
  | { kind: 'approve' | 'stop' | 'export'; id: string }
  | { kind: 'sync' | 'folder' }
export const contextKinds = ['mention', 'screenshot', 'directory'] as const
export type ContextPick = {
  kind: (typeof contextKinds)[number]
  folder: string
  language: 'en' | 'zh-CN'
}
export type ContextResult = { value?: string; error?: string }
export function validPick(p: ContextPick) {
  return (
    !!p &&
    contextKinds.includes(p.kind) &&
    typeof p.folder === 'string' &&
    p.folder.length <= 4096 &&
    !p.folder.includes('\0') &&
    (p.language === 'zh-CN' || p.language === 'en')
  )
}
export interface OravaApi {
  pick: (p: ContextPick) => Promise<ContextResult>
  send: (action: Action) => Promise<string>
  subscribe: (cb: (s: Snapshot) => void) => () => void
}
export function activity(t: Task) {
  return Math.max(t.created, t.approved ?? 0, ...t.runs.map((r) => r.end ?? r.start))
}
export function recentFirst(a: Task, b: Task) {
  return activity(b) - activity(a) || b.created - a.created
}
export function phase(t: Task) {
  if (t.approved) return 'complete'
  if (t.runs.some((r) => r.state === 'running')) return 'running'
  const last = t.runs.at(-1)!
  if (t.mode === 'parallel' && t.runs.length === 2 && t.runs.some((r) => r.state !== 'done'))
    return 'partial'
  if (last.state !== 'done') return last.state
  if (t.mode === 'review') return t.runs.length === 1 ? 'handoff' : 'waiting'
  return 'done'
}
export function nextAgent(agent: Agent): Agent {
  return agent === 'codex' ? 'claude' : 'codex'
}
export function valid(a: Action): boolean {
  if (!a || typeof a !== 'object') return false
  const string = (v: unknown, n: number) =>
    typeof v === 'string' && !!v.trim() && v.length <= n && !v.includes('\0')
  if (a.kind === 'sync' || a.kind === 'folder') return true
  if (a.kind === 'start' || a.kind === 'continue') {
    if (a.attachments !== undefined && attachmentError(a.attachments)) return false
    if (
      a.permission !== undefined &&
      a.permission !== 'readonly' &&
      !permissions.includes(a.permission)
    )
      return false
    if (a.language !== undefined && a.language !== 'en' && a.language !== 'zh-CN') return false
    if (
      a.kind === 'start' &&
      a.mode === 'parallel' &&
      a.permission !== undefined &&
      a.permission !== 'readonly'
    )
      return false
    if (a.effort !== undefined && !isEffort(a.effort)) return false
  }
  if (a.kind === 'start')
    return (
      string(a.goal, goalLimit) &&
      string(a.folder, 4096) &&
      agents.includes(a.agent) &&
      ['solo', 'review', 'parallel'].includes(a.mode) &&
      (a.model === undefined || modelId(a.model))
    )
  if (!('id' in a) || !string(a.id, 64)) return false
  return a.kind === 'continue'
    ? string(a.input, followUpLimit) &&
        agents.includes(a.agent) &&
        (a.model === undefined || modelId(a.model))
    : ['approve', 'stop', 'export'].includes(a.kind)
}

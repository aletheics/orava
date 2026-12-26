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
export const permissions = ['readonly', 'edit'] as const
export type Permission = (typeof permissions)[number]
export interface RunSettings {
  permission?: Permission
  agent: Agent
  model?: string
  effort?: Effort
}
export interface Run extends RunSettings {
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
type RequestSettings = RunSettings & { language?: 'zh-CN' | 'en' }
export type Action =
  | ({ kind: 'start'; goal: string; folder: string; mode: Mode } & RequestSettings)
  | ({ kind: 'continue'; id: string; input: string } & RequestSettings)
  | { kind: 'approve' | 'stop' | 'export'; id: string }
  | { kind: 'sync' | 'folder' }
export interface OravaApi {
  send: (action: Action) => Promise<string>
  subscribe: (cb: (s: Snapshot) => void) => () => void
}
export function phase(t: Task) {
  if (t.approved) return 'complete'
  if (t.runs.some((r) => r.state === 'running')) return 'running'
  const last = t.runs.at(-1)!
  if (last.state !== 'done') return last.state
  if (t.mode === 'parallel' && t.runs.length === 2 && t.runs.some((r) => r.state !== 'done'))
    return 'partial'
  return t.mode === 'review' && t.runs.length === 1 ? 'handoff' : 'waiting'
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
    if (a.permission !== undefined && !permissions.includes(a.permission)) return false
    if (a.language !== undefined && a.language !== 'en' && a.language !== 'zh-CN') return false
    if (a.kind === 'start' && a.mode === 'parallel' && a.permission === 'edit') return false
    if (a.effort !== undefined && !isEffort(a.effort)) return false
  }
  if (a.kind === 'start')
    return (
      string(a.goal, 6000) &&
      string(a.folder, 4096) &&
      agents.includes(a.agent) &&
      ['solo', 'review', 'parallel'].includes(a.mode) &&
      (a.model === undefined || modelId(a.model))
    )
  if (!('id' in a) || !string(a.id, 64)) return false
  return a.kind === 'continue'
    ? string(a.input, 60000) &&
        agents.includes(a.agent) &&
        (a.model === undefined || modelId(a.model))
    : ['approve', 'stop', 'export'].includes(a.kind)
}

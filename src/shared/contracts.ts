export const agents = ['codex', 'claude', 'demo'] as const
export type Agent = (typeof agents)[number]
export type Mode = 'solo' | 'parallel' | 'review'
export type State = 'running' | 'failed' | 'stopped' | 'done'
export interface Run {
  agent: Agent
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
  projects: string[]
  tasks: Task[]
  available: Record<Agent, boolean>
}
export type Action =
  | { kind: 'start'; goal: string; folder: string; mode: Mode; agent: Agent }
  | { kind: 'continue'; id: string; input: string; agent: Agent }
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
  return agent === 'codex' ? 'claude' : agent === 'claude' ? 'codex' : 'demo'
}
export function valid(a: Action): boolean {
  if (!a || typeof a !== 'object') return false
  const string = (v: unknown, n: number) =>
    typeof v === 'string' && !!v.trim() && v.length <= n && !v.includes('\0')
  if (a.kind === 'sync' || a.kind === 'folder') return true
  if (a.kind === 'start')
    return (
      string(a.goal, 6000) &&
      string(a.folder, 4096) &&
      agents.includes(a.agent) &&
      ['solo', 'review', 'parallel'].includes(a.mode)
    )
  if (!('id' in a) || !string(a.id, 64)) return false
  return a.kind === 'continue'
    ? string(a.input, 60000) && agents.includes(a.agent)
    : ['approve', 'stop', 'export'].includes(a.kind)
}

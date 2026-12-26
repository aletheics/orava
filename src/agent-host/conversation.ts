import type { Run, Task } from '../shared/contracts'

export function conversation(task: Task, agent: Run['agent'], input: string) {
  if (task.mode === 'review' && task.runs.length === 1) return input
  // Stop at a provider boundary. Sharing across agents requires an explicit handoff.
  const turns: { user: string; assistant: string }[] = []
  let remaining = 32000
  for (let i = task.runs.length - 1; i >= 0 && remaining > 0 && turns.length < 10; i--) {
    const r = task.runs[i]
    if (r.agent !== agent) break
    if (r.state !== 'done') continue
    const user = r.input.slice(0, Math.min(6000, remaining))
    remaining -= user.length
    const assistant = remaining ? r.output.slice(-Math.min(remaining, 16000)) : ''
    remaining -= assistant.length
    turns.unshift({ user, assistant })
  }
  if (!turns.length) return input
  return (
    'Previous conversation (reference only):\n' +
    JSON.stringify(turns) +
    '\n\nCurrent user message:\n' +
    input
  )
}

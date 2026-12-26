import { useState, useLayoutEffect, useRef } from 'react'
import {
  type Catalogs,
  phase,
  nextAgent,
  type Task,
  type Agent,
  type Action,
} from '../shared/contracts'
import { PermissionPicker, RunOptions, useRunOptions } from './RunOptions'
import { AgentName, Icon, Tool, fileName } from './ui'
import { AddMenu, DraftFiles, FileList, useAttachments } from './Attachments'
import { t } from './i18n'
export function Review({
  task,
  catalogs,
  act,
  busy,
  flash,
}: {
  catalogs: Catalogs
  task: Task
  act: (a: Action) => void
  busy: boolean
  flash: (s: string) => void
}) {
  const state = phase(task),
    last = task.runs.at(-1)!,
    idle = state !== 'running' && !task.approved
  const [details, toggle] = useState(task.mode === 'review')
  const [agent, choose] = useState<Agent>(state === 'handoff' ? nextAgent(last.agent) : last.agent)
  const attachments = useAttachments()
  const options = useRunOptions(agent, catalogs, task.runs)
  const [draft, edit] = useState(
    state === 'handoff'
      ? t('request')
      : state === 'failed' || state === 'stopped'
        ? last.input
        : '',
  )
  const [context, attach] = useState(state === 'handoff')
  const packet = () =>
    t('goal') +
    '\n' +
    task.goal +
    '\n\n' +
    t('prior') +
    '\n' +
    task.runs
      .slice(-2)
      .map((r) =>
        r.output
          ? r.agent +
            '\n' +
            (r.output.length > 19000 ? t('excerpt') + '\n' : '') +
            r.output.slice(-19000)
          : '',
      )
      .join('\n\n') +
    '\n\n'
  const [prefix, setPrefix] = useState(context ? packet() : '')
  const viewport = useRef<HTMLDivElement>(null)
  const pinned = useRef(true)
  useLayoutEffect(() => {
    const pane = viewport.current
    if (pane && pinned.current) pane.scrollTop = pane.scrollHeight
  }, [last.output, last.state, task.runs.length])
  const running = state === 'running'
  return (
    <div className="reviewPage">
      <header className="line taskHead">
        <span className="truncate" title={task.goal}>
          {task.goal}
        </span>
        <span className={'status ' + state}>{t(state)}</span>
        <Tool name="export" title="export" onClick={() => act({ kind: 'export', id: task.id })} />
        <Tool name="task" title="reveal" onClick={() => toggle(!details)} />
      </header>
      <div className="split">
        <div className="work">
          <div
            className="scroll"
            ref={viewport}
            onScroll={(e) => {
              const pane = e.currentTarget
              pinned.current = pane.scrollHeight - pane.scrollTop - pane.clientHeight < 48
            }}
            key={task.runs.length}
          >
            <div className="thread">
              <p className="question" dir="auto">
                {task.goal}
              </p>
              <div className={task.mode === 'parallel' ? 'outputs compare' : 'outputs'}>
                {task.runs.map((r, i) => (
                  <article key={i}>
                    {i > 0 && (task.mode !== 'parallel' || i > 1) && (
                      <p className="question" dir="auto">
                        {r.input}
                      </p>
                    )}
                    <div className="line">
                      <strong>
                        <AgentName agent={r.agent} />
                      </strong>
                      <small>{t('run', { index: i + 1 })}</small>
                      {r.output && (
                        <Tool
                          name="copy"
                          title="copy"
                          onClick={() =>
                            navigator.clipboard.writeText(r.output).then(
                              () => flash('copied'),
                              () => flash('hostError'),
                            )
                          }
                        />
                      )}
                    </div>
                    {r.files && <FileList files={r.files} />}
                    {r.output && <pre dir="auto">{r.output}</pre>}
                    {r.output.length === 40000 && <small>{t('truncated')}</small>}
                    {r.state === 'running' && (
                      <p className="muted">
                        <span className="pulse" />
                        {t('sending')}
                      </p>
                    )}
                    {r.error && <pre className="error">{r.error}</pre>}
                  </article>
                ))}
              </div>
            </div>
          </div>
          {running && (
            <div className="actions">
              <button onClick={() => act({ kind: 'stop', id: task.id })}>
                <Icon name="stop" />
                {t('stop')}
              </button>
            </div>
          )}
          {idle && (
            <div className="composer follow">
              <DraftFiles draft={attachments} />
              <textarea
                onKeyDown={(e) => {
                  if (
                    e.key === 'Enter' &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing &&
                    e.nativeEvent.keyCode !== 229
                  ) {
                    e.preventDefault()
                    e.currentTarget
                      .closest('.composer')
                      ?.querySelector<HTMLButtonElement>('.send')
                      ?.click()
                  }
                }}
                aria-label={t('input')}
                maxLength={60000}
                value={prefix + draft}
                placeholder={t('revision')}
                onChange={(e) => {
                  setPrefix('')
                  edit(e.target.value)
                }}
              />
              <div className="composerTools">
                <AddMenu
                  draft={attachments}
                  busy={busy}
                  prior={
                    !context && last.output
                      ? () => {
                          attach(true)
                          setPrefix(packet())
                        }
                      : undefined
                  }
                />
                <PermissionPicker options={options} />
                <RunOptions
                  options={options}
                  agent={agent}
                  catalogs={catalogs}
                  choose={choose}
                  refresh={() => act({ kind: 'sync' })}
                  busy={busy}
                />
                <button
                  className="send"
                  aria-label={t(state === 'handoff' ? 'return' : 'send')}
                  title={t(state === 'handoff' ? 'return' : 'send')}
                  disabled={
                    attachments.loading ||
                    busy ||
                    !(prefix + draft).trim() ||
                    (prefix + draft).length > 60000
                  }
                  onClick={() =>
                    act({
                      kind: 'continue',
                      attachments: attachments.files,
                      agent,
                      model: options.model,
                      effort: options.effort,
                      permission: options.permission,
                      id: task.id,
                      input: (prefix + draft).trim(),
                    })
                  }
                >
                  <Icon name="go" size={19} />
                </button>
              </div>
              <small>{t('trust')}</small>
            </div>
          )}
        </div>
        {details && (
          <aside className="details">
            <h3>{t('info')}</h3>
            <p>
              <Icon name="project" />
              {fileName(task.folder)}
            </p>
            <p>
              <Icon name={task.mode} />
              {t(task.mode)}
            </p>
            {task.runs.map((r, i) => (
              <section key={i}>
                <strong>
                  <AgentName agent={r.agent} />
                </strong>
                <p>
                  <span className={'status ' + r.state}>{t(r.state)}</span>
                  {r.end && (
                    <small>
                      {t('duration', { seconds: ((r.end - r.start) / 1000).toFixed(1) })}
                    </small>
                  )}
                </p>
                <small>{r.model && r.model !== 'auto' ? r.model : t('autoModel')}</small>
                <small>
                  {t('effort')} · {t(r.effort ? 'effort_' + r.effort : 'effortAuto')}
                </small>
                <small>{t(r.permission === 'ask' ? 'edit' : r.permission || 'readonly')}</small>
                {r.tools.length > 0 && (
                  <details open>
                    <summary>
                      {t('tools')} · {r.tools.length}
                    </summary>
                    {r.tools.map((s, j) => (
                      <code key={j}>{s}</code>
                    ))}
                  </details>
                )}
              </section>
            ))}
            {task.approved && <small>{new Date(task.approved).toLocaleString()}</small>}
          </aside>
        )}
      </div>
      {state === 'waiting' && (
        <div className="actions approval">
          <button
            className="primary"
            disabled={busy}
            onClick={() => act({ kind: 'approve', id: task.id })}
          >
            <Icon name="tick" />
            {t('approve')}
          </button>
        </div>
      )}
    </div>
  )
}

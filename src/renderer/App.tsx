import { useState, useRef, useEffect, type PointerEvent as ReactPointerEvent } from 'react'
import { MotionConfig } from 'motion/react'
import {
  agents,
  nextAgent,
  fileInfo,
  goalLimit,
  phase,
  recentFirst,
  type Agent,
  type Action,
  type Snapshot,
  type Mode,
  type Task,
} from '../shared/contracts'
import { Icon, Glide, Pick, Modal, Tool, AgentName, label, fileName } from './ui'
import { initial, setLang, t } from './i18n'
import { PermissionPicker, RunOptions, useRunOptions, modelName } from './RunOptions'
import { attachmentEvents, AddMenu, DraftFiles, FileList, useAttachments } from './Attachments'
import { Review } from './Review'
import { Settings } from './Settings'
type Page = 'new' | 'all' | 'waiting' | 'complete'
const modes = ['solo', 'parallel', 'review'] as const
const pages = ['new', 'all', 'waiting', 'complete'] as const
export default function App() {
  const [data, update] = useState<Snapshot>()
  const [page, go] = useState<Page>('new'),
    [id, open] = useState(''),
    [sidebar, show] = useState(true)
  const [query, search] = useState(''),
    [draft, edit] = useState(''),
    [mode, select] = useState<Mode>('solo')
  const [agent, choose] = useState<Agent>(
      localStorage.getItem('defaultAgent') === 'claude' ? 'claude' : 'codex',
    ),
    [config, settings] = useState(false),
    [lang, language] = useState(initial)
  const attachments = useAttachments()
  const options = useRunOptions(agent, data?.catalogs)
  const [theme, appearance] = useState(localStorage.getItem('theme') || 'system')
  const [sidebarWidth, setSidebarWidth] = useState(
    Number(localStorage.getItem('sidebarWidth')) || 244,
  )
  const [note, flash] = useState(''),
    [busy, lock] = useState(false),
    [confirm, ask] = useState<Action>()
  const entry = useRef<HTMLTextAreaElement>(null),
    filter = useRef<HTMLInputElement>(null)
  const first = useRef(true),
    starting = useRef<'home' | 'side' | null>(null)
  const folder = data?.projects[0] || ''
  const task = data?.tasks.find((r) => r.id === id)
  const folderRef = useRef('')
  const [collapsed, fold] = useState<string[]>([])
  const [expanded, expand] = useState<string[]>([])
  const [project, setProject] = useState('')
  const active = project || folder
  function navigate(p: Page) {
    go(p)
    open('')
    search('')
    flash('')
    if (p === 'new') requestAnimationFrame(() => entry.current?.focus())
  }
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('theme', theme)
  }, [theme])
  useEffect(() => {
    if (!note) return
    const handle = setTimeout(() => flash(''), 5000)
    return () => clearTimeout(handle)
  }, [note])
  useEffect(() => {
    const off = window.orava.subscribe((s) => {
      update(s)
      if (first.current) {
        first.current = false
        if (!localStorage.getItem('defaultAgent'))
          choose(agents.find((a) => s.available[a]) ?? 'codex')
      }
      if (s.projects[0] !== folderRef.current) {
        folderRef.current = s.projects[0]
        setProject(s.projects[0] || '')
      }
      if (starting.current && s.tasks[0] && s.tasks[0].id !== previous.current) {
        const fromHome = starting.current === 'home'
        starting.current = null
        fold((old) => old.filter((f) => f !== s.tasks[0].folder))
        open(s.tasks[0].id)
        if (fromHome) {
          select('solo')
          edit('')
        }
      }
    })
    void window.orava.send({ kind: 'sync' }).then(flash)
    return off
  }, [])
  const previous = useRef('')
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (config || confirm || e.isComposing || !(e.ctrlKey || e.metaKey)) return
      if (e.key === 'n') {
        e.preventDefault()
        navigate('new')
      }
      if (e.key === 'k') {
        e.preventDefault()
        navigate('all')
        requestAnimationFrame(() => filter.current?.focus())
      }
      if (e.key === 'b') {
        e.preventDefault()
        show((s) => !s)
      }
      if (e.key === ',') {
        e.preventDefault()
        settings(true)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [config, confirm])
  async function act(a: Action, confirmed = false) {
    if (busy) return
    if (a.kind === 'start' || a.kind === 'continue') {
      if (a.kind === 'start' && !active) {
        flash('choose')
        return
      }
      if (!data?.available[a.agent]) {
        flash('missing')
        return
      }
      if (
        a.kind === 'start' &&
        a.mode === 'parallel' &&
        (!data.available.codex || !data.available.claude)
      ) {
        flash('unavailable')
        return
      }
      if (!confirmed && !!a.attachments?.length) {
        ask(a)
        return
      }
    }
    ask(undefined)
    flash('')
    lock(true)
    if (a.kind === 'start') {
      previous.current = data?.tasks[0]?.id || ''
      starting.current = task ? 'side' : 'home'
    }
    try {
      const message = await window.orava.send(
        'agent' in a ? { ...a, language: lang === 'en' ? 'en' : 'zh-CN' } : a,
      )
      if (!message && (a.kind === 'start' || a.kind === 'continue')) {
        options.setPermission('ask')
        if (a.kind === 'start' && !task) attachments.remove()
      }
      if (message) flash(message)
    } catch {
      flash('hostError')
    } finally {
      starting.current = null
      lock(false)
    }
  }
  const start = () => {
    if (draft.trim() && !attachments.loading)
      void act({
        kind: 'start',
        goal: draft.trim(),
        attachments: attachments.files,
        agent,
        model: options.model,
        effort: options.effort,
        permission: mode === 'parallel' ? 'readonly' : options.permission,
        mode,
        folder: active,
      })
  }
  if (!data) return <div className="loading">{t(note || 'applying')}</div>
  const sessions = data.tasks.slice().sort(recentFirst)
  const groups = new Map<string, Task[]>()
  for (const item of sessions) {
    if (!groups.has(item.folder)) groups.set(item.folder, [])
    groups.get(item.folder)!.push(item)
  }
  function visit(item: Task) {
    setProject(item.folder)
    fold((old) => old.filter((f) => f !== item.folder))
    open(item.id)
  }
  const pending = (r: Task) => ['handoff', 'waiting'].includes(phase(r))
  const count = data.tasks.filter(pending).length
  const list = sessions.filter(
    (r) =>
      (page === 'waiting'
        ? pending(r)
        : page === 'complete'
          ? ['done', 'complete'].includes(phase(r))
          : true) &&
      [r.goal, r.folder, ...r.runs.map((v) => v.agent)]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase()),
  )
  const openFolder = () => act({ kind: 'folder' })
  const resizeSidebar = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!sidebar) return
    const start = event.clientX
    const width = sidebarWidth
    const move = (next: PointerEvent) => {
      const value = Math.max(196, Math.min(420, width + next.clientX - start))
      setSidebarWidth(value)
      localStorage.setItem('sidebarWidth', String(value))
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up, { once: true })
  }
  return (
    <MotionConfig reducedMotion="user">
      <div
        className={'shell' + (sidebar ? '' : ' collapsed')}
        style={sidebar ? { gridTemplateColumns: `${sidebarWidth}px minmax(0, 1fr)` } : undefined}
      >
        <div className="bar">
          <img src="./orava-mark.svg" alt="" />
          <b>Orava</b>
          <Tool name="sidebar" title="sidebar" onClick={() => show(!sidebar)} />
          <Tool
            name="search"
            title="search"
            onClick={() => {
              navigate('all')
              requestAnimationFrame(() => filter.current?.focus())
            }}
          />
          {task && (
            <button className="crumb" onClick={() => navigate(page)}>
              {t('back')}
            </button>
          )}
        </div>
        {sidebar && (
          <aside className="side">
            <div
              className="sidebarResize"
              role="separator"
              aria-orientation="vertical"
              aria-label={t('resizeSidebar')}
              onPointerDown={resizeSidebar}
            />
            <Glide>
              {pages.map((p) => (
                <button
                  data-row
                  key={p}
                  aria-current={!task && page === p ? 'page' : undefined}
                  onClick={() => navigate(p)}
                >
                  <Icon name={p} />
                  {t(p)}
                  {p === 'new' && <kbd>Ctrl N</kbd>}
                  {p === 'waiting' && count > 0 && <em>{count}</em>}
                </button>
              ))}
            </Glide>
            <div className="sideTitle">
              {t('proj')}
              <Tool name="add" title="add" onClick={openFolder} />
            </div>
            <div className="projects">
              <Glide>
                {data.projects.map((f) => {
                  const items = groups.get(f) || []
                  const hidden = collapsed.includes(f)
                  const more = expanded.includes(f)
                  const projectTasks = hidden ? [] : more ? items : items.slice(0, 6)
                  return (
                    <div className="projectGroup" key={f}>
                      <div className="projectHead">
                        <button
                          className="tool"
                          aria-label={t('toggleProject') + ' ' + fileName(f)}
                          aria-expanded={!hidden}
                          onClick={() =>
                            fold((old) => (hidden ? old.filter((x) => x !== f) : [...old, f]))
                          }
                        >
                          <Icon name={hidden ? 'right' : 'down'} size={13} />
                        </button>
                        <button
                          data-row
                          title={f}
                          aria-current={active === f && !task ? 'page' : undefined}
                          onClick={() => {
                            fold((old) => old.filter((x) => x !== f))
                            setProject(f)
                            navigate('new')
                          }}
                        >
                          <Icon name="project" />
                          <span className="truncate">{fileName(f)}</span>
                        </button>
                      </div>
                      {projectTasks.map((r) => (
                        <button
                          data-row
                          className="sessionRow"
                          key={r.id}
                          aria-current={id === r.id ? 'page' : undefined}
                          title={r.goal}
                          onClick={() => visit(r)}
                        >
                          <i className={'dot ' + phase(r)} />
                          <span className="truncate">{r.goal}</span>
                        </button>
                      ))}
                      {!hidden && items.length > 6 && (
                        <button
                          data-row
                          className="sessionRow"
                          aria-expanded={more}
                          onClick={() =>
                            expand((old) => (more ? old.filter((x) => x !== f) : [...old, f]))
                          }
                        >
                          {t(more ? 'showLess' : 'show')} · {items.length}
                        </button>
                      )}
                    </div>
                  )
                })}
                {!data.projects.length && (
                  <button data-row onClick={openFolder}>
                    <Icon name="folder" />
                    {t('add')}
                  </button>
                )}
              </Glide>
            </div>
            {sessions.length > 0 && (
              <>
                <div className="sideTitle">{t('recent')}</div>
                <div className="sideScroll">
                  <Glide>
                    {sessions.slice(0, 16).map((item) => (
                      <button
                        key={item.id}
                        data-row
                        aria-current={id === item.id ? 'page' : undefined}
                        title={item.folder + ' · ' + item.goal}
                        onClick={() => visit(item)}
                      >
                        <i className={'dot ' + phase(item)} />
                        <span className="truncate">{item.goal}</span>
                        <small className="truncate">{fileName(item.folder)}</small>
                      </button>
                    ))}
                  </Glide>
                </div>
              </>
            )}
            <footer>
              <button onClick={() => settings(true)}>
                <Icon name="local" />
                {t('local')} · {Number(data.available.codex) + Number(data.available.claude)} Agent
              </button>
              <Tool name="settings" title="settings" onClick={() => settings(true)} />
            </footer>
          </aside>
        )}
        <main>
          {task ? (
            <Review
              key={task.id + '-' + task.runs.length + '-' + phase(task)}
              catalogs={data.catalogs}
              task={task}
              artifacts={groups.get(task.folder) ?? []}
              act={act}
              busy={busy}
              flash={flash}
            />
          ) : (
            <div className={'center ' + (page === 'new' ? 'home' : 'list')} key={page}>
              {page === 'new' ? (
                <>
                  <h1>{t('hello')}</h1>
                  <div className="box">
                    <div className="composer" {...attachmentEvents(attachments)}>
                      <DraftFiles draft={attachments} />
                      <textarea
                        ref={entry}
                        value={draft}
                        aria-label={t('goal')}
                        maxLength={goalLimit}
                        placeholder={t('prompt')}
                        onChange={(e) => edit(e.target.value)}
                        onKeyDown={(e) => {
                          if (
                            e.key === 'Enter' &&
                            !e.shiftKey &&
                            !e.nativeEvent.isComposing &&
                            e.nativeEvent.keyCode !== 229
                          ) {
                            e.preventDefault()
                            start()
                          }
                        }}
                      />
                      <div className="composerTools">
                        <AddMenu
                          project={active}
                          artifacts={groups.get(active) ?? []}
                          agent={agent}
                          delegate={(a) => {
                            choose(a)
                            options.setPermission('ask')
                          }}
                          insert={(s) => {
                            const box = entry.current
                            const start = box?.selectionStart ?? draft.length
                            const next =
                              draft.slice(0, start) + s + draft.slice(box?.selectionEnd ?? start)
                            if (next.length > goalLimit) return flash('tooLong')
                            edit(next)
                            requestAnimationFrame(() => {
                              box?.focus()
                              box?.setSelectionRange(start + s.length, start + s.length)
                            })
                          }}
                          draft={attachments}
                          busy={busy}
                          folder={openFolder}
                        />
                        <PermissionPicker options={options} locked={mode === 'parallel'} />
                        <RunOptions
                          options={options}
                          agent={agent}
                          catalogs={data.catalogs}
                          choose={(value) => {
                            choose(value)
                            localStorage.setItem('defaultAgent', value)
                          }}
                          refresh={() => void act({ kind: 'sync' })}
                          busy={busy}
                        />
                        <button
                          className="send"
                          aria-label={t('start')}
                          title={t('start')}
                          disabled={
                            busy || attachments.loading || !draft.trim() || !data.available[agent]
                          }
                          onClick={start}
                        >
                          <Icon name="go" size={19} />
                        </button>
                      </div>
                    </div>
                    <div className="line lower">
                      {active ? (
                        <Pick
                          title="proj"
                          options={data.projects}
                          value={active}
                          change={setProject}
                          render={(f) => (
                            <>
                              <Icon name="project" />
                              <span className="truncate">{fileName(f)}</span>
                            </>
                          )}
                        />
                      ) : (
                        <button onClick={openFolder}>
                          <Icon name="project" />
                          {t('folder')}
                        </button>
                      )}
                      <div className="segments">
                        {modes.map((m) => (
                          <button
                            key={m}
                            aria-pressed={mode === m}
                            onClick={() => {
                              select(m)
                              if (m === 'parallel') options.setPermission('ask')
                            }}
                          >
                            <Icon name={m} size={14} />
                            {t(m)}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  <small className="hint">{t('trust')}</small>
                  {!data.available[agent] && (
                    <button onClick={() => settings(true)}>
                      <Icon name="settings" />
                      {t('missing')}
                    </button>
                  )}
                </>
              ) : (
                <>
                  <h2>{t(page)}</h2>
                  <div className="filter">
                    <Icon name="search" />
                    <input
                      ref={filter}
                      value={query}
                      placeholder={t('search')}
                      aria-label={t('search')}
                      onChange={(e) => search(e.target.value)}
                    />
                    {query && <Tool name="close" title="clear" onClick={() => search('')} />}
                  </div>
                </>
              )}
              {page === 'new' && !list.length ? (
                <section className="examples">
                  <h4>{t('tips')}</h4>
                  <Glide>
                    {['one', 'two', 'three'].map((item) => (
                      <button
                        key={item}
                        data-row
                        onClick={() => {
                          edit(t(item))
                          select('solo')
                          options.setPermission('ask')
                          entry.current?.focus()
                        }}
                      >
                        <Icon name="new" />
                        {t(item)}
                        <Icon name="right" size={14} />
                      </button>
                    ))}
                  </Glide>
                </section>
              ) : (
                <section>
                  {page === 'new' && (
                    <h4>
                      {t('recent')}
                      <button onClick={() => navigate('all')}>
                        {t('show')}
                        <Icon name="right" size={12} />
                      </button>
                    </h4>
                  )}
                  <Glide>
                    {list.slice(0, page === 'new' ? 5 : undefined).map((r) => (
                      <button data-row key={r.id} className="taskRow" onClick={() => visit(r)}>
                        <Icon name={r.mode} />
                        <span className="truncate">{r.goal}</span>
                        <small>{fileName(r.folder)}</small>
                        <span className={'status ' + phase(r)}>{t(phase(r))}</span>
                      </button>
                    ))}
                  </Glide>
                  {!list.length && (
                    <div className="blank">
                      <Icon name="task" size={32} />
                      <h3>{t(query ? 'noMatch' : 'none')}</h3>
                      <small>
                        {t(
                          page === 'waiting'
                            ? 'empty'
                            : page === 'complete'
                              ? 'emptyComplete'
                              : 'history',
                        )}
                      </small>
                      <button onClick={() => navigate('new')}>
                        <Icon name="add" />
                        {t('new')}
                      </button>
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
        </main>
        {note && (
          <div className="toast" role="status">
            {t(note)}
          </div>
        )}
        {config && (
          <Modal title="settings" close={() => settings(false)}>
            <Settings
              theme={theme}
              setTheme={appearance}
              language={lang}
              setLanguage={(value) => {
                setLang(value)
                language(value)
              }}
              agent={agent}
              setAgent={(value) => {
                localStorage.setItem('defaultAgent', value)
                choose(value)
              }}
              snapshot={data}
              refresh={() => void act({ kind: 'sync' })}
            />
          </Modal>
        )}
        {confirm && 'agent' in confirm && (
          <Modal title="confirm" close={() => ask(undefined)}>
            <strong>
              <AgentName agent={confirm.agent} /> · {t(confirm.permission || 'readonly')}
            </strong>
            <small>
              {modelName(data.catalogs[confirm.agent], confirm.model)} · {t('effort')} ·{' '}
              {t(confirm.effort ? 'effort_' + confirm.effort : 'effortAuto')}
            </small>
            {confirm.kind === 'start' && confirm.mode === 'parallel' && (
              <small>
                {label(nextAgent(confirm.agent))} · {t('autoModel')} · {t('effortAuto')} ·{' '}
                {t('readonly')}
              </small>
            )}
            {!!confirm.attachments?.length && (
              <>
                <p>{t('fileNotice')}</p>
                <FileList files={confirm.attachments.map(fileInfo)} />
              </>
            )}
            {confirm.permission === 'full' && <p>{t('fullWarning')}</p>}
            <code>{confirm.kind === 'start' ? confirm.folder : task?.folder}</code>
            <div className="actions">
              <button onClick={() => ask(undefined)}>{t('decline')}</button>
              <button className="primary" onClick={() => act(confirm, true)}>
                {t('confirm')}
              </button>
            </div>
          </Modal>
        )}
      </div>
    </MotionConfig>
  )
}

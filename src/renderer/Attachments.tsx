import { useRef, useState } from 'react'
import { Menu } from '@base-ui/react/menu'
import {
  attachmentError,
  photoLimit,
  type PhotoType,
  type Task,
  type Agent,
  nextAgent,
  fileInfo,
  byteLimit,
  fileLimit,
  type Attachment,
  type FileInfo,
} from '../shared/contracts'
import { Icon, Modal } from './ui'
import { t } from './i18n'

export function useAttachments() {
  const [files, set] = useState<Attachment[]>([])
  const [loading, load] = useState(false)
  const [error, warn] = useState('')
  function merge(extra: Attachment[]) {
    const next = files.concat(extra)
    const reason = attachmentError(next)
    warn(reason)
    if (!reason) set(next)
  }
  async function add(incoming: File[], pasted = false) {
    if (!incoming.length || loading) return
    if (files.length + incoming.length > fileLimit) return warn('fileCount')
    load(true)
    warn('')
    try {
      let total = files.reduce((sum, file) => sum + (file.image ? fileInfo(file).bytes : 0), 0)
      const names = new Set(files.map((file) => file.name))
      const extra: Attachment[] = []
      for (const file of incoming) {
        if (file.type.startsWith('image/')) {
          if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
            return warn('fileFormat')
          total += file.size
          if (total > photoLimit) return warn('photoSize')
          const data = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(String(reader.result).split(',')[1])
            reader.onerror = () => reject(reader.error)
            reader.readAsDataURL(file)
          })
          let name = file.name
          if (pasted && names.has(name)) {
            const dot = name.lastIndexOf('.')
            const stem = dot > 0 ? name.slice(0, dot) : name
            const suffix = dot > 0 ? name.slice(dot) : ''
            let index = 2
            do {
              name = stem + '-' + index++ + suffix
            } while (names.has(name))
          }
          names.add(name)
          extra.push({ name, image: file.type as PhotoType, text: data })
        } else {
          names.add(file.name)
          if (file.size > byteLimit) return warn('fileSize')
          extra.push({
            name: file.name,
            text: new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()),
          })
        }
      }
      merge(extra)
    } catch {
      warn('fileFormat')
    } finally {
      load(false)
    }
  }
  async function pick(
    kind: 'directory' | 'mention' | 'screenshot',
    folder: string,
    insert: (s: string) => void,
  ) {
    load(true)
    warn('')
    try {
      const { error, value } = await window.orava.pick({
        kind,
        folder,
        language: document.documentElement.lang === 'en' ? 'en' : 'zh-CN',
      })
      if (error) warn(error)
      if (!value) return
      if (kind === 'mention') insert('@' + JSON.stringify(value) + ' ')
      if (kind === 'directory') {
        const tree = JSON.parse(value)
        merge([{ name: tree.name + '.tree.json', text: value }])
      }
      if (kind === 'screenshot')
        merge([{ name: 'capture-' + Date.now() + '.png', image: 'image/png', text: value }])
    } catch {
      warn('pickFailed')
    } finally {
      load(false)
    }
  }
  function remove(name?: string) {
    warn('')
    set((old) => (name ? old.filter((file) => file.name !== name) : []))
  }
  return { files, loading, error, add, remove, merge, pick }
}

type Draft = ReturnType<typeof useAttachments>

export function FileList({
  files,
  remove,
}: {
  files: FileInfo[]
  remove?: (name: string) => void
}) {
  if (!files.length) return null
  return (
    <div className="fileList">
      {files.map(({ name, bytes }) => (
        <div key={name} className="fileChip">
          <Icon name="file" size={14} />
          <span className="truncate" title={name} dir="auto">
            {name}
          </span>
          <small>{Math.ceil(bytes / 1024)} KB</small>
          {remove && (
            <button
              type="button"
              className="tool"
              aria-label={t('removeFile', { name })}
              onKeyDown={(e) => {
                if (e.key === 'Backspace' || e.key === 'Delete') {
                  e.preventDefault()
                  if (!e.repeat) {
                    e.currentTarget.closest('.composer')?.querySelector('textarea')?.focus()
                    remove(name)
                  }
                }
              }}
              onClick={() => remove(name)}
            >
              <Icon name="close" size={13} />
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
export function DraftFiles({ draft }: { draft: Draft }) {
  return (
    <>
      {draft.files.some((f) => f.image) && (
        <div className="photoTray">
          {draft.files
            .filter((f) => f.image)
            .map((f) => (
              <img key={f.name} src={'data:' + f.image + ';base64,' + f.text} alt={f.name} />
            ))}
        </div>
      )}
      <FileList
        files={draft.files.map(fileInfo)}
        remove={draft.loading ? undefined : draft.remove}
      />
      {draft.loading && <small role="status">{t('readingFiles')}</small>}
      {draft.error && (
        <small role="alert" className="error">
          {t(draft.error)}
        </small>
      )}
    </>
  )
}

export function attachmentEvents(draft: Draft) {
  return {
    onDragOver: (e: React.DragEvent) => {
      if (e.dataTransfer.types.includes('Files')) e.preventDefault()
    },
    onDrop: (e: React.DragEvent) => {
      if (e.dataTransfer.files.length) {
        e.preventDefault()
        void draft.add(Array.from(e.dataTransfer.files))
      }
    },
    onPaste: (e: React.ClipboardEvent) => {
      if (e.clipboardData.files.length) {
        e.preventDefault()
        void draft.add(Array.from(e.clipboardData.files), true)
      }
    },
    onKeyDownCapture: (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (!(e.target instanceof HTMLTextAreaElement) || e.nativeEvent.isComposing || draft.loading)
        return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'u') {
        e.preventDefault()
        e.currentTarget.querySelector<HTMLInputElement>('input[type=file]')?.click()
      }
      if (
        e.key === 'Backspace' &&
        !e.target.value &&
        !e.repeat &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.shiftKey &&
        !e.metaKey &&
        draft.files.length
      ) {
        e.preventDefault()
        e.currentTarget.querySelector<HTMLButtonElement>('.fileChip:last-child button')?.focus()
      }
    },
  }
}
export function AddMenu({
  draft,
  folder,
  prior,
  busy,
  project,
  insert,
  artifacts,
  delegate,
  agent,
  side,
}: {
  draft: Draft
  folder?: () => void
  prior?: () => void
  busy: boolean
  project: string
  insert: (s: string) => void
  artifacts: Task[]
  delegate: (a: Agent) => void
  agent: Agent
  side?: () => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [panel, show] = useState<'artifacts' | 'commands' | null>(null)
  const choices =
    panel === 'artifacts'
      ? artifacts
          .flatMap((task) => task.runs.map((r, i) => ({ task, r, i })))
          .filter((x) => x.r.output)
      : []
  const row = (key: string, icon: import('./ui').IconName, action: () => void) => (
    <Menu.Item key={key} className="option" onClick={action}>
      <Icon name={icon} />
      {t(key)}
    </Menu.Item>
  )
  return (
    <>
      <input
        type="file"
        hidden
        multiple
        ref={input}
        aria-label={t('addFile')}
        onChange={(e) => {
          const picked = Array.from(e.target.files || [])
          e.target.value = ''
          void draft.add(picked)
        }}
      />
      <Menu.Root>
        <Menu.Trigger
          className="tool"
          disabled={busy || draft.loading}
          aria-label={t('addContext')}
          title={t('addContext')}
        >
          <Icon name="add" size={19} />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner className="floating" sideOffset={6} align="start">
            <Menu.Popup className="menu contextMenu">
              {row('addFile', 'file', () => input.current?.click())}
              {row('directory', 'project', () => void draft.pick('directory', project, insert))}
              {row('artifacts', 'task', () => show('artifacts'))}
              {row('screenshot', 'local', () => void draft.pick('screenshot', project, insert))}
              {row('mention', 'search', () => void draft.pick('mention', project, insert))}
              {row('commands', 'all', () => show('commands'))}
              {row('delegate', 'review', () => delegate(nextAgent(agent)))}
              {side && row('sideChat', 'parallel', side)}
              {prior && row('prior', 'copy', prior)}
              {folder && row('add', 'folder', folder)}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      {panel && (
        <Modal title={panel} close={() => show(null)}>
          {panel === 'commands' ? (
            ['explain', 'fix', 'tests', 'summarize', 'planWork'].map((k) => (
              <button
                className="assetChoice"
                key={k}
                onClick={() => {
                  show(null)
                  insert(t('template_' + k) + ' ')
                }}
              >
                <kbd>/{k}</kbd>
                {t(k)}
              </button>
            ))
          ) : choices.length ? (
            choices.map(({ task, r, i }) => (
              <button
                className="assetChoice"
                key={task.id + '-' + i}
                title={r.output.slice(0, 200)}
                onClick={() => {
                  draft.merge([
                    {
                      name: r.agent + '-' + task.id.slice(0, 8) + '-' + (i + 1) + '.md',
                      text: r.output,
                    },
                  ])
                  show(null)
                }}
              >
                <span className="truncate">{task.goal}</span>
                <small>
                  {r.agent} · {i + 1}
                </small>
              </button>
            ))
          ) : (
            <p>{t('emptyAssets')}</p>
          )}
        </Modal>
      )}
    </>
  )
}

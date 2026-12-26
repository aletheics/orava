import { useRef, useState } from 'react'
import { Menu } from '@base-ui/react/menu'
import {
  attachmentError,
  fileInfo,
  byteLimit,
  fileLimit,
  type Attachment,
  type FileInfo,
} from '../shared/contracts'
import { Icon } from './ui'
import { t } from './i18n'

export function useAttachments() {
  const [files, set] = useState<Attachment[]>([])
  const [loading, load] = useState(false)
  const [error, warn] = useState('')
  async function add(incoming: File[]) {
    if (!incoming.length || loading) return
    if (files.length + incoming.length > fileLimit) return warn('fileCount')
    if (incoming.reduce((sum, f) => sum + f.size, 0) > byteLimit) return warn('fileSize')
    load(true)
    warn('')
    try {
      const decoder = new TextDecoder('utf-8', { fatal: true })
      const next = [...files]
      for (const file of incoming) {
        next.push({ name: file.name, text: decoder.decode(await file.arrayBuffer()) })
      }
      const reason = attachmentError(next)
      if (reason) warn(reason)
      else set(next)
    } catch {
      warn('fileFormat')
    } finally {
      load(false)
    }
  }
  function remove(name?: string) {
    warn('')
    set((old) => (name ? old.filter((file) => file.name !== name) : []))
  }
  return { files, loading, error, add, remove }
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
export function AddMenu({
  draft,
  folder,
  prior,
  busy,
}: {
  draft: Draft
  folder?: () => void
  prior?: () => void
  busy: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        type="file"
        multiple
        hidden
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
            <Menu.Popup className="menu">
              <Menu.Item className="option" onClick={() => input.current?.click()}>
                <Icon name="file" />
                {t('addFile')}
              </Menu.Item>
              {folder && (
                <Menu.Item className="option" onClick={folder}>
                  <Icon name="folder" />
                  {t('add')}
                </Menu.Item>
              )}
              {prior && (
                <Menu.Item className="option" onClick={prior}>
                  <Icon name="copy" />
                  {t('prior')}
                </Menu.Item>
              )}
              <small className="modelNote">{t('fileHelp')}</small>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </>
  )
}

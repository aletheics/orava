import { OpenAI, Claude } from '@lobehub/icons'
import { useState, type ReactNode } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  AddIcon,
  ArrowDown01Icon,
  ArrowRight01Icon,
  ArrowUp02Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  ComputerIcon,
  Copy01Icon,
  Download01Icon,
  Folder01Icon,
  FolderAddIcon,
  GridViewIcon,
  InboxIcon,
  Layers01Icon,
  PencilEdit02Icon,
  Search01Icon,
  Settings01Icon,
  Shield01Icon,
  SidebarLeft01Icon,
  SquareIcon,
  Task01Icon,
  Tick02Icon,
  UserMultipleIcon,
  ViewIcon,
} from '@hugeicons/core-free-icons'
import { Menu } from '@base-ui/react/menu'
import { Dialog } from '@base-ui/react/dialog'
import { motion } from 'motion/react'
import { t } from './i18n'
import type { Agent } from '../shared/contracts'
const icons = {
  new: PencilEdit02Icon,
  all: GridViewIcon,
  waiting: InboxIcon,
  complete: CheckmarkCircle02Icon,
  project: Folder01Icon,
  add: AddIcon,
  settings: Settings01Icon,
  down: ArrowDown01Icon,
  go: ArrowUp02Icon,
  right: ArrowRight01Icon,
  stop: SquareIcon,
  close: Cancel01Icon,
  search: Search01Icon,
  local: ComputerIcon,
  copy: Copy01Icon,
  export: Download01Icon,
  task: Task01Icon,
  clock: Clock01Icon,
  sidebar: SidebarLeft01Icon,
  solo: ViewIcon,
  parallel: Layers01Icon,
  review: UserMultipleIcon,
  readonly: Shield01Icon,
  tick: Tick02Icon,
  folder: FolderAddIcon,
}
export type IconName = keyof typeof icons
export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return <HugeiconsIcon icon={icons[name]} size={size} strokeWidth={1.9} aria-hidden />
}
export const label = (a: Agent) =>
  a === 'demo' ? t('demo') : a === 'codex' ? 'Codex' : 'Claude Code'
export const fileName = (s: string) => s.split(/[\\/]/).pop() || s
export function AgentName({ agent, size = 17 }: { agent: Agent; size?: number }) {
  return (
    <>
      <span className="mark" aria-hidden>
        {agent === 'claude' ? (
          <Claude.Color size={size} />
        ) : agent === 'codex' ? (
          <OpenAI size={size} />
        ) : (
          <Icon name="local" />
        )}
      </span>
      {label(agent)}
    </>
  )
}
export function Tool({
  name,
  title,
  onClick,
}: {
  name: IconName
  title: string
  onClick: () => void
}) {
  return (
    <button type="button" className="tool" title={t(title)} aria-label={t(title)} onClick={onClick}>
      <Icon name={name} />
    </button>
  )
}
export function Glide({ children }: { children: ReactNode }) {
  const [pos, set] = useState<{ y: number; h: number }>()
  return (
    <div
      className="glide"
      onPointerLeave={() => set(undefined)}
      onPointerMove={(e) => {
        const row = (e.target as HTMLElement).closest<HTMLElement>('[data-row]')
        if (!row || row.getAttribute('aria-current') === 'page') {
          if (pos) set(undefined)
          return
        }
        if (row.offsetTop !== pos?.y) set({ y: row.offsetTop, h: row.offsetHeight })
      }}
    >
      {pos && (
        <motion.i
          initial={false}
          animate={{ y: pos.y }}
          style={{ height: pos.h }}
          transition={{ type: 'spring', stiffness: 640, damping: 44 }}
        />
      )}
      {children}
    </div>
  )
}
export function Pick<T extends string>({
  value,
  options,
  change,
  title,
  render,
}: {
  value: T
  options: readonly T[]
  change: (s: T) => void
  title: string
  render?: (s: T) => ReactNode
}) {
  const draw = render || t
  return (
    <Menu.Root>
      <Menu.Trigger className="pick" aria-label={t(title)} title={t(title)}>
        {draw(value)}
        <Icon name="down" size={13} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={5} className="floating">
          <Menu.Popup className="menu">
            {options.map((o) => (
              <Menu.Item key={o} className="option" onClick={() => change(o)}>
                {draw(o)}
                {value === o && <Icon name="tick" />}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="veil" />
        <Dialog.Popup className="dialog">
          <div className="line">
            <Dialog.Title>{t(title)}</Dialog.Title>
            <Tool name="close" title="close" onClick={close} />
          </div>
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

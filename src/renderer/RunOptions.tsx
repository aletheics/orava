import { useState } from 'react'
import { Menu } from '@base-ui/react/menu'
import {
  agents,
  permissions,
  type Permission,
  offered,
  selectedModel,
  type Effort,
  type Agent,
  type Catalogs,
  type Catalog,
  type Run,
} from '../shared/contracts'
import { AgentName, Icon, Pick } from './ui'
import { t } from './i18n'

export function useRunOptions(agent: Agent, catalogs?: Catalogs, runs: Run[] = []) {
  const [models, set] = useState(() =>
    Object.fromEntries(
      agents.map((a) => {
        const last = runs
          .slice()
          .reverse()
          .find((r) => r.agent === a)
        return [a, last ? last.model || 'auto' : localStorage.getItem('model.' + a) || 'auto']
      }),
    ),
  )
  const catalog = catalogs?.[agent]
  const model = catalog && offered(catalog, models[agent]) ? models[agent] : 'auto'
  function select(id: string) {
    set((prev) => ({ ...prev, [agent]: id }))
    if (!runs.length) localStorage.setItem('model.' + agent, id)
  }
  const current = catalog && selectedModel(catalog, model)
  const key = agent + '|' + (current?.id || model)
  const [levels, setLevels] = useState<Record<string, Effort | undefined>>({})
  const chosen = levels[key]
  const effort = chosen && current?.efforts.includes(chosen) ? chosen : undefined
  const setEffort = (level: Effort | 'auto') =>
    setLevels((prev) => ({ ...prev, [key]: level === 'auto' ? undefined : level }))
  const [permission, setPermission] = useState<Permission>('readonly')
  return { model, select, current, effort, setEffort, permission, setPermission }
}

export function PermissionPicker({
  options,
  locked = false,
}: {
  options: ReturnType<typeof useRunOptions>
  locked?: boolean
}) {
  if (locked)
    return (
      <small title={t('compare')}>
        <Icon name="readonly" />
        {t('readonly')}
      </small>
    )
  return (
    <Pick
      title="permission"
      value={options.permission}
      options={permissions}
      change={options.setPermission}
      render={(p) => (
        <>
          <Icon name={p === 'edit' ? 'new' : 'readonly'} size={15} />
          {t(p)}
        </>
      )}
    />
  )
}

export function modelName(catalog: Catalog, id = 'auto') {
  return id === 'auto' ? catalog.defaultId || t('autoModel') : id
}

export function RunOptions({
  agent,
  choose,
  catalogs,
  options,
  refresh,
  busy,
}: {
  agent: Agent
  choose: (a: Agent) => void
  catalogs: Catalogs
  options: ReturnType<typeof useRunOptions>
  refresh: () => void
  busy: boolean
}) {
  const catalog = catalogs[agent]
  return (
    <div className="runOptions">
      <Pick
        title="lead"
        value={agent}
        options={agents}
        change={choose}
        render={(a) => <AgentName agent={a} />}
      />
      <Menu.Root>
        <Menu.Trigger
          className="pick modelTrigger"
          aria-label={t('model')}
          title={modelName(catalog, options.model)}
        >
          <span className="truncate">{modelName(catalog, options.model)}</span>
          <Icon name="down" size={13} />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner className="floating" sideOffset={6} align="end">
            <Menu.Popup className="menu modelMenu">
              <Menu.Item className="option" onClick={() => options.select('auto')}>
                {t('autoModel')}
                {options.model === 'auto' && <Icon name="tick" />}
              </Menu.Item>
              {catalog.models.map((m) => (
                <Menu.Item key={m.id} className="option" onClick={() => options.select(m.id)}>
                  <span className="truncate" title={m.id}>
                    {m.id}
                  </span>
                  <small>{t(m.source)}</small>
                  {options.model === m.id && <Icon name="tick" />}
                </Menu.Item>
              ))}
              {(catalog.warning || !catalog.models.length) && (
                <small className="modelNote">
                  {t(catalog.warning ? 'modelWarning' : 'noModels')}
                </small>
              )}
              <Menu.Item className="option refreshModels" disabled={busy} onClick={refresh}>
                <Icon name="local" />
                {t('refreshModels')}
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <Menu.Root>
        <Menu.Trigger className="pick" aria-label={t('effort')} title={t('effort')}>
          {options.effort
            ? t('effort_' + options.effort)
            : options.current?.defaultEffort
              ? t('effort_' + options.current.defaultEffort)
              : t('effortAuto')}
          <Icon name="down" size={13} />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner className="floating" sideOffset={6} align="end">
            <Menu.Popup className="menu">
              <Menu.Item className="option" onClick={() => options.setEffort('auto')}>
                {t('effortAuto')}
                {options.current?.defaultEffort &&
                  ' · ' + t('effort_' + options.current.defaultEffort)}
                {!options.effort && <Icon name="tick" />}
              </Menu.Item>
              {options.current?.efforts.map((level) => (
                <Menu.Item className="option" key={level} onClick={() => options.setEffort(level)}>
                  {t('effort_' + level)}
                  {options.effort === level && <Icon name="tick" />}
                </Menu.Item>
              ))}
              {!options.current?.efforts.length ? (
                <small className="modelNote">{t('noLevels')}</small>
              ) : (
                agent === 'claude' && <small className="modelNote">{t('cliLevels')}</small>
              )}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </div>
  )
}

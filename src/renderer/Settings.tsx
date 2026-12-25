import { useMemo, useState } from 'react'
import { agents, type Agent, type Snapshot } from '../shared/contracts'
import { AgentName, Glide, Icon, Pick } from './ui'
import { t } from './i18n'

const sections = ['general', 'agents', 'shortcuts', 'about'] as const
type Section = (typeof sections)[number]

export function Settings({
  theme,
  setTheme,
  language,
  setLanguage,
  agent,
  setAgent,
  snapshot,
  refresh,
}: {
  theme: string
  setTheme: (theme: string) => void
  language: string
  setLanguage: (language: string) => void
  agent: Agent
  setAgent: (agent: Agent) => void
  snapshot: Snapshot
  refresh: () => void
}) {
  const [section, select] = useState<Section>('general')
  const [query, search] = useState('')
  const matches = useMemo(
    () =>
      sections.filter((key) =>
        [t(key), t(key + 'Description')].join(' ').toLowerCase().includes(query.toLowerCase()),
      ),
    [query, language],
  )
  return (
    <div className="settingsPage">
      <div className="settingsLayout">
        <aside className="settingsNav">
          <label className="settingsSearch">
            <Icon name="search" />
            <input
              autoFocus
              value={query}
              placeholder={t('searchSettings')}
              aria-label={t('searchSettings')}
              onChange={(event) => search(event.target.value)}
            />
          </label>
          <Glide>
            {matches.map((key) => (
              <button
                data-row
                key={key}
                aria-current={section === key ? 'page' : undefined}
                onClick={() => select(key)}
              >
                <Icon
                  name={
                    key === 'general'
                      ? 'settings'
                      : key === 'agents'
                        ? 'local'
                        : key === 'shortcuts'
                          ? 'task'
                          : 'task'
                  }
                />
                {t(key)}
              </button>
            ))}
          </Glide>
          {!matches.length && <small className="settingsEmpty">{t('noMatch')}</small>}
          <small className="settingsVersion">Orava · 0.1.0</small>
        </aside>
        <main className="settingsContent">
          <h3>{t(section)}</h3>
          <p className="settingsDescription">{t(section + 'Description')}</p>
          {section === 'general' && (
            <section className="settingGroup">
              <div className="settingRow">
                <div>
                  <strong>{t('appearance')}</strong>
                  <small>{t('appearanceDescription')}</small>
                </div>
                <Pick
                  title="appearance"
                  value={theme}
                  options={['system', 'light', 'dark']}
                  change={setTheme}
                />
              </div>
              <div className="settingRow">
                <div>
                  <strong>{t('lang')}</strong>
                  <small>{t('languageDescription')}</small>
                </div>
                <Pick
                  title="lang"
                  value={language}
                  options={['zh-CN', 'en']}
                  change={setLanguage}
                  render={(value) => (value === 'en' ? 'English' : '简体中文')}
                />
              </div>
              <div className="settingRow">
                <div>
                  <strong>{t('lead')}</strong>
                  <small>{t('defaultAgentDescription')}</small>
                </div>
                <Pick
                  title="lead"
                  value={agent}
                  options={agents}
                  change={setAgent}
                  render={(value) => <AgentName agent={value} />}
                />
              </div>
            </section>
          )}
          {section === 'agents' && (
            <section className="settingGroup">
              <div className="settingRow settingActions">
                <div>
                  <strong>{t('agents')}</strong>
                  <small>{t('connection')}</small>
                </div>
                <button onClick={refresh}>
                  <Icon name="down" />
                  {t('refresh')}
                </button>
              </div>
              {agents.map((name) => (
                <div className="agentSetting" key={name}>
                  <strong>
                    <AgentName agent={name} />
                  </strong>
                  <span className={snapshot.available[name] ? 'agentDetected' : 'agentMissing'}>
                    <i />
                    {t(snapshot.available[name] ? 'ok' : 'offline')}
                  </span>
                </div>
              ))}
              <small className="settingsNote">{t('agentPathHelp')}</small>
            </section>
          )}
          {section === 'shortcuts' && (
            <section className="settingGroup">
              {(
                [
                  ['shortcutNew', 'Ctrl N'],
                  ['shortcutSearch', 'Ctrl K'],
                  ['shortcutSidebar', 'Ctrl B'],
                  ['shortcutSettings', 'Ctrl ,'],
                ] as const
              ).map(([key, value]) => (
                <div className="settingRow shortcutRow" key={key}>
                  <strong>{t(key)}</strong>
                  <kbd>{value}</kbd>
                </div>
              ))}
            </section>
          )}
          {section === 'about' && (
            <section className="settingGroup">
              <div className="aboutMark">
                <img src="./orava-mark.svg" alt="" />
                <strong>Orava</strong>
                <small>0.1.0</small>
              </div>
              <p>{t('aboutDescription')}</p>
              <small>GitHub · aletheics/orava</small>
            </section>
          )}
        </main>
      </div>
    </div>
  )
}

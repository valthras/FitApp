import { useLayoutEffect, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { AppState, navs, useApp } from './state'
import { getGeneration, loadLog, save, subscribe, syncLog } from './storage'
import { useOffline } from './offline'
import { Backups, Guide, initTheme } from './Settings'
import { Button } from './ui'
import { BrandMark, Icon } from './Icon'
import { Today, Plan } from './Training'
import { Nutrition } from './Nutrition'
import { Progress } from './Progress'
import { History } from './History'
import { WorkoutScreen } from './Workout'
import './style.css'
import './refresh.css'

function Header() {
  const { view, open } = useApp()
  return (
    <header className="app-header">
      <div className="bar-content">
        <a className="brand" data-action="navigate" href="#overview" aria-label="Formwork, Today">
          <BrandMark />
          Formwork
        </a>
        <nav className="tab-bar" aria-label="Main navigation">
          {navs.map(([key, label, icon]) => {
            const selected = key === view || (view === 'session' && key === 'plan')
            return (
              <a
                key={key}
                data-action="navigate"
                href={'#' + key}
                className={'nav-link ' + (selected ? 'selected' : '')}
                aria-current={selected ? 'page' : undefined}
              >
                <Icon name={icon} size={20} />
                <span>{label}</span>
              </a>
            )
          })}
        </nav>
        <button
          type="button"
          className="guide-button"
          data-action="guide"
          aria-label="Program guide"
          onClick={() => open(<Guide />)}
        >
          <Icon name="guide" size={19} />
          <span>Program guide</span>
        </button>
      </div>
    </header>
  )
}
function Recovery() {
  const { open } = useApp()
  return (
    <main id="main">
      <section className="card trend-card">
        <h1>Log unavailable</h1>
        <p className="muted">
          Formwork couldn’t open your log. Nothing has been reset. Check device storage and try again.
          Keep this installation and its site data.
        </p>
        <div className="form-foot">
          <Button action="retry-read" className="btn primary" onClick={() => location.reload()}>
            Try again
          </Button>
          <Button action="backups" onClick={() => open(<Backups />)}>
            Local backups
          </Button>
        </div>
      </section>
    </main>
  )
}
const screens = {
  overview: Today,
  plan: Plan,
  nutrition: Nutrition,
  progress: Progress,
  history: History,
  session: WorkoutScreen,
}

function App() {
  const { log, problem, view, dialog, message, open, notify } = useApp()
  const offline = useOffline()
  const counting = view === 'session' && !!log?.active?.timer
  useLayoutEffect(() => {
    document.body.dataset.view = view
    document.body.classList.toggle('has-timer', counting)
    document.title = (navs.find(([key]) => key === view)?.[1] ?? 'Active workout') + ' · Formwork'
  }, [view, counting])
  const Screen = screens[view]
  return (
    <>
      <button
        className="skip"
        type="button"
        data-action="skip"
        onClick={() => document.getElementById('main')?.focus()}
      >
        Skip to content
      </button>
      <p id="install-status" role="status" hidden={!offline.show}>
        {offline.status}
      </p>
      <p id="storage-status" role="alert" hidden={!problem}>
        {problem}{' '}
        <Button
          className="text-btn"
          action="retry-save"
          onClick={() => {
            if (save({})) notify('Changes saved')
          }}
        >
          Retry
        </Button>{' '}
        <Button className="text-btn" action="backups" onClick={() => open(<Backups />)}>
          Backups
        </Button>
      </p>
      <div id="shell">
        {log ? (
          <div className="layout">
            <Header />
            <main id="main" tabIndex={-1}>
              <Screen />
            </main>
          </div>
        ) : (
          <Recovery />
        )}
      </div>
      {dialog}
      <div id="notice" role="status" aria-live="polite" className={!dialog && message ? 'show' : ''}>
        {!dialog && message}
      </div>
    </>
  )
}
function Root() {
  const generation = useSyncExternalStore(subscribe, getGeneration)
  // A restored or externally replaced log invalidates selections, forms and undo stacks.
  return (
    <AppState key={generation}>
      <App />
    </AppState>
  )
}
initTheme()
loadLog()
window.addEventListener('storage', syncLog)
createRoot(document.getElementById('root')!).render(<Root />)

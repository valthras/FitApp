import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  makeBackup,
  parseLog,
  preference,
  readCopies,
  restoreBackup,
  safeToReload,
  setPreference,
  THEME,
  TIP,
  type Copy,
} from './storage'
import { TrainingGuide } from './TrainingGuide'
import { useApp } from './state'
import { Button, Confirm, Sheet, Small } from './ui'
import type { Log } from './model'

const system = matchMedia('(prefers-color-scheme: dark)')
function applyTheme(theme: string) {
  const dark = theme === 'dark' || (theme === 'auto' && system.matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!.content = dark
    ? '#000000'
    : '#f2f2f7'
}
export function initTheme() {
  const apply = () => applyTheme(preference(THEME) || 'auto')
  apply()
  system.addEventListener('change', apply)
}
export function InstallTip() {
  const { open } = useApp()
  const [visible, setVisible] = useState(
    () =>
      !preference(TIP) &&
      ((navigator as Navigator & { standalone?: boolean }).standalone ||
        matchMedia('(display-mode: standalone)').matches),
  )
  if (!visible) return null
  return (
    <aside className="install-tip card" aria-label="Home Screen updates">
      <div>
        <h3>Keep this Home Screen icon</h3>
        <p>
          Removing Formwork can erase your log and local backups. Tap Update now when an update appears,
          or check for updates in the Program guide.
        </p>
        <Button action="guide" className="text-btn" icon="guide" onClick={() => open(<Guide />)}>
          Open Program guide
        </Button>
      </div>
      <Small
        action="dismiss-tip"
        icon="close"
        label="Dismiss Home Screen tip"
        onClick={() => {
          setVisible(false)
          setPreference(TIP, '1')
        }}
      />
    </aside>
  )
}
function applyUpdate(report: (message: string) => void) {
  if (safeToReload()) location.reload()
  else report('Reload paused. Keep Formwork open and check that your log is saved first.')
}

export function UpdateBanner() {
  const {
    offline: { update },
    dialog,
    problem,
    entries,
    workouts,
    notify,
  } = useApp()
  const [dismissed, setDismissed] = useState<ServiceWorker | null>(null)
  if (!update || update === dismissed || dialog || problem) return null
  return (
    <aside className="update-banner" aria-label="App update">
      <div role="status">
        <strong>Update ready</strong>
        {!!(entries.length || workouts.length) && <p>Updating clears Undo.</p>}
      </div>
      <Button action="apply-update" className="btn primary" onClick={() => applyUpdate(notify)}>
        Update now
      </Button>
      <Small
        action="dismiss-update"
        icon="close"
        label="Dismiss update"
        onClick={() => {
          setDismissed(update)
          notify('You can update later in the Program guide.')
        }}
      />
    </aside>
  )
}

function UpdateButton() {
  const {
    entries,
    workouts,
    offline: { checkForUpdates, update },
  } = useApp()
  const [message, setMessage] = useState('')
  const [checking, setChecking] = useState(false)
  const [blocked, setBlocked] = useState('')
  async function check() {
    setChecking(true)
    setMessage('Checking for updates…')
    try {
      const result = await checkForUpdates()
      if (result === 'offline') setMessage('Connect to the internet to check for updates.')
      if (result === 'current') setMessage('Formwork is up to date.')
    } catch {
      setMessage('Couldn’t check for updates. Keep this installation and try again when online.')
    } finally {
      setChecking(false)
    }
  }
  return (
    <>
      <Button
        disabled={checking}
        action={update ? 'apply-update' : 'check-updates'}
        icon="repeat"
        onClick={update ? () => applyUpdate(setBlocked) : check}
      >
        {update ? 'Update now' : 'Check for updates'}
      </Button>
      <p id="update-status" role="status">
        {update
          ? blocked ||
            'Update ready.' + (entries.length || workouts.length ? ' Updating clears Undo.' : '')
          : message}
      </p>
    </>
  )
}

export function Guide() {
  const {
    open,
    notify,
    offline: { status },
  } = useApp()
  return (
    <Sheet title="Program guide">
      <section className="app-updates">
        <div className="week-top">
          <h3>Formwork</h3>
          <span id="guide-offline-status" role="status">
            {status}
          </span>
        </div>
        <p>
          Your Home Screen icon may stay the same after an update. Removing Formwork can erase your log
          and local backups.
        </p>
        <UpdateButton />
        <div className="settings-row">
          <Button action="backups" icon="history" onClick={() => open(<Backups />)}>
            Local backups
          </Button>
          <label>
            Appearance
            <select
              id="appearance"
              defaultValue={preference(THEME) || 'auto'}
              onChange={(e) => {
                const theme = e.target.value
                applyTheme(theme)
                if (!setPreference(THEME, theme)) notify('Theme changed for this session only.')
              }}
            >
              <option value="auto">System</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>
        </div>
      </section>
      <TrainingGuide />
    </Sheet>
  )
}

function describe(log: Log) {
  const count = (n: number, one: string, many = one + 's') => n + ' ' + (n === 1 ? one : many)
  return (
    [
      count(log.history.length, 'workout'),
      count(log.entries.length, 'entry', 'entries'),
      count(log.measures.length, 'check-in'),
    ].join(' · ') + (log.active ? ' · Workout in progress' : '')
  )
}
function backupSummary(copy: Copy) {
  try {
    return describe(parseLog(copy.raw))
  } catch {
    return null
  }
}
export function Backups() {
  const { log, notify } = useApp()
  const [copies, setCopies] = useState<Copy[]>()
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [choice, choose] = useState<Copy | 'replace' | null>(null)
  const [message, setMessage] = useState('')
  const abort = useRef(new AbortController())
  useLayoutEffect(() => () => abort.current.abort(), [])
  useEffect(() => {
    readCopies()
      .then(setCopies)
      .catch(() => setFailed(true))
  }, [])
  const manual = copies?.some((copy) => copy.slot === 'manual')
  function cancel() {
    choose(null)
  }
  async function backup() {
    setBusy(true)
    try {
      await makeBackup()
      setCopies(await readCopies())
      setMessage('Backup saved on this device.')
      cancel()
    } catch {
      notify('Couldn’t save a backup. Check storage and try again.')
    } finally {
      setBusy(false)
    }
  }
  async function restore(copy: Copy) {
    setBusy(true)
    try {
      await restoreBackup(copy, abort.current.signal)
    } catch {
      notify('Restore stopped. Check storage and close other Formwork tabs before retrying.')
      setBusy(false)
    }
  }
  if (choice === 'replace')
    return (
      <Confirm
        title="Replace backup?"
        action="confirm-backup"
        label="Replace backup"
        onConfirm={backup}
        disabled={busy}
        onCancel={cancel}
        danger={false}
      >
        <p>This replaces your manual backup with the current log. Your live log stays unchanged.</p>
      </Confirm>
    )
  if (choice)
    return (
      <Confirm
        title="Restore backup?"
        action="confirm-restore"
        label="Restore backup"
        onConfirm={() => restore(choice)}
        disabled={busy}
        onCancel={cancel}
      >
        <p>
          This replaces your entire log, including unfinished sessions. A safety copy of the current log
          will be kept on this device.
        </p>
      </Confirm>
    )
  return (
    <Sheet title="Local backups">
      {!copies ? (
        <p id="backup-loading">
          {failed
            ? 'Local backups are unavailable. Check storage permissions and free space.'
            : 'Checking this device…'}
        </p>
      ) : (
        <>
          <p>
            Backups belong to this copy of Formwork. Removing the app or clearing site data can erase
            both your log and these backups.
          </p>
          {message && (
            <p role="status" className="prior">
              {message}
            </p>
          )}
          {copies.length ? (
            copies.map((copy, i) => {
              const summary = backupSummary(copy)
              return summary ? (
                <div className="history-ex" key={copy.slot}>
                  <h3>
                    {copy.slot === 'manual' ? 'Your backup' : 'Before restore'} ·{' '}
                    {new Date(copy.time).toLocaleString()}
                  </h3>
                  <p>{summary}</p>
                  <Button
                    action="restore"
                    className="text-btn"
                    disabled={busy}
                    data-copy={i}
                    onClick={() => choose(copy)}
                  >
                    Restore…
                  </Button>
                </div>
              ) : (
                <p key={copy.slot} className="note-line">
                  An unreadable original is preserved on this device.
                </p>
              )
            })
          ) : (
            <p className="note-line">
              No backups in this copy. If you reinstalled, check the original Home Screen app and the
              site in Safari. Each can have a separate log.
            </p>
          )}
          {log && (
            <div className="history-ex">
              <h3>Current log</h3>
              <p>{describe(log)}</p>
              <Button
                action="backup"
                className="btn primary"
                disabled={busy}
                onClick={manual ? () => choose('replace') : backup}
              >
                {manual ? 'Replace backup…' : 'Create backup'}
              </Button>
            </div>
          )}
        </>
      )}
    </Sheet>
  )
}

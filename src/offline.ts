import { useCallback, useEffect, useRef, useState } from 'react'

function checkSavedFiles(worker: ServiceWorker) {
  return new Promise<boolean>((resolve) => {
    const channel = new MessageChannel()
    const timeout = setTimeout(() => finish(false), 12000)
    function finish(ready: boolean) {
      clearTimeout(timeout)
      channel.port1.close()
      resolve(ready)
    }
    channel.port1.onmessage = (event) => finish(event.data === true)
    worker.postMessage('check-formwork-cache', [channel.port2])
  })
}
function waitForActivation(worker: ServiceWorker) {
  return new Promise<void>((resolve, reject) => {
    function checkState() {
      if (worker.state === 'activated') resolve()
      else if (worker.state === 'redundant') reject(new Error('Installation failed'))
      else return
      worker.removeEventListener('statechange', checkState)
    }
    worker.addEventListener('statechange', checkState)
    checkState()
  })
}

let pageWorker: ServiceWorker | null
const ready = 'Ready offline'
async function register() {
  if (import.meta.env.DEV) return 'Development preview'
  if (!window.isSecureContext || !('serviceWorker' in navigator))
    return 'Open Formwork over HTTPS to use it offline.'
  const workers = navigator.serviceWorker
  pageWorker = workers.controller
  const registration = await workers
    .register('./sw.js', { scope: './', updateViaCache: 'none' })
    .catch(() => workers.getRegistration('./'))
  if (!registration) throw new Error('Registration failed')
  if (registration.installing && !registration.active) await waitForActivation(registration.installing)
  const current = await workers.ready
  pageWorker ??= current.active
  if (
    current.scope !== registration.scope ||
    !current.active ||
    !(await checkSavedFiles(current.active))
  )
    throw new Error('Incomplete cache')
  return ready
}
const setup = register().catch(
  () => 'Offline setup is incomplete. Reconnect and reload the app to try again.',
)
export function useOffline() {
  const [status, setStatus] = useState('Checking offline availability…')
  const [update, setUpdate] = useState<ServiceWorker | null>(null)
  const pending = useRef<Promise<CheckResult> | null>(null)
  const checkForUpdates = useCallback(() => {
    // A single resume can trigger pageshow, visibilitychange and a worker change.
    pending.current ??= findUpdate(update)
      .then((result) => {
        if (typeof result !== 'string') setUpdate(result)
        return result
      })
      .finally(() => {
        pending.current = null
      })
    return pending.current
  }, [update])
  useEffect(() => {
    void setup.then(setStatus)
    if (import.meta.env.DEV || !('serviceWorker' in navigator)) return

    function checkWhenVisible() {
      if (document.visibilityState !== 'visible') return
      // Automatic checks are best effort. The guide reports manual check failures.
      void checkForUpdates().catch(() => {})
    }
    if (!update) checkWhenVisible()
    document.addEventListener('visibilitychange', checkWhenVisible)
    window.addEventListener('pageshow', checkWhenVisible)
    window.addEventListener('online', checkWhenVisible)
    navigator.serviceWorker.addEventListener('controllerchange', checkWhenVisible)
    const timer = setInterval(checkWhenVisible, 5 * 60 * 1000)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', checkWhenVisible)
      window.removeEventListener('pageshow', checkWhenVisible)
      window.removeEventListener('online', checkWhenVisible)
      navigator.serviceWorker.removeEventListener('controllerchange', checkWhenVisible)
    }
  }, [checkForUpdates, update])
  return {
    status,
    update,
    checkForUpdates,
    show:
      status !== ready &&
      status !== 'Development preview' &&
      status !== 'Checking offline availability…',
  }
}

// This page may still be running the previous release after a new worker takes control.
type CheckResult = ServiceWorker | 'current' | 'offline'
async function findUpdate(offered: ServiceWorker | null): Promise<CheckResult> {
  await setup
  const registration = await navigator.serviceWorker.getRegistration('./')
  if (!pageWorker || !registration?.active || registration.scope !== new URL('./', location.href).href)
    throw new Error('Offline setup is incomplete')
  // Verify a newly activated worker immediately. Keep checking for later releases
  // even when an earlier offer has been dismissed without reloading.
  const known = registration.active === pageWorker || registration.active === offered
  if (known && !registration.installing && !registration.waiting) {
    if (!navigator.onLine) return offered || 'offline'
    await registration.update()
  }
  const worker = registration.installing || registration.waiting || registration.active
  await waitForActivation(worker)
  if (worker !== registration.active || !(await checkSavedFiles(worker)))
    throw new Error('Incomplete update')
  return worker === pageWorker ? 'current' : worker
}

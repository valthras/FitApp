import { useEffect, useState } from 'react'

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
  useEffect(() => {
    void setup.then(setStatus)
  }, [])
  return {
    status,
    show:
      status !== ready &&
      status !== 'Development preview' &&
      status !== 'Checking offline availability…',
  }
}

// This page may still be running the previous release after a new worker takes control.
export async function checkForUpdates() {
  await setup
  const registration = await navigator.serviceWorker.getRegistration('./')
  if (!pageWorker || !registration?.active || registration.scope !== new URL('./', location.href).href)
    throw new Error('Offline setup is incomplete')
  if (registration.active === pageWorker && !registration.installing && !registration.waiting) {
    if (!navigator.onLine) return 'offline'
    await registration.update()
  }
  const worker = registration.installing || registration.waiting || registration.active
  await waitForActivation(worker)
  if (worker !== registration.active || !(await checkSavedFiles(worker)))
    throw new Error('Incomplete update')
  return worker === pageWorker ? 'current' : 'ready'
}

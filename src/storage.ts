import { dateObj, dayKey, defaults, id, macros, measures, metrics, type Log } from './model'

const KEY = 'formwork.log.v1'
export const THEME = 'formwork.theme'
export const TIP = 'formwork.installTipDismissed'
export function preference(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
export function setPreference(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}

type Data = Record<string, unknown>
const object = (x: unknown): x is Data => !!x && typeof x === 'object' && !Array.isArray(x)
const date = (x: unknown) =>
  typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x) && dayKey(dateObj(x)) === x
const list = (xs: unknown, check: (x: Data) => boolean) =>
  Array.isArray(xs) && xs.every((x) => object(x) && check(x))
const hasId = (x: Data) => typeof x.id === 'string' && /^[a-zA-Z0-9_-]+$/.test(x.id)
const timer = (t: unknown) =>
  t === null || (object(t) && Number.isFinite(t.left) && (t.end === null || Number.isFinite(t.end)))
const pair = (xs: unknown) => Array.isArray(xs) && xs.length === 2 && xs.every(Number.isFinite)
function session(s: unknown): s is Data & { exercises: Data[] } {
  return (
    object(s) &&
    hasId(s) &&
    date(s.date) &&
    (s.p === 0 || s.p === 1 || s.p === 2) &&
    Array.isArray(s.exercises) &&
    s.exercises.length > 0 &&
    list(
      s.exercises,
      (e) =>
        typeof e.choice === 'string' &&
        pair(e.rest) &&
        pair(e.reps) &&
        Number.isInteger(e.sets) &&
        list(
          e.rows,
          (r) =>
            typeof r.done === 'boolean' &&
            (!r.done ||
              (Number.isFinite(r.kg) &&
                Number.isFinite(r.reps) &&
                (!e.pair || (Number.isFinite(r.kg2) && Number.isFinite(r.reps2))))),
        ),
    )
  )
}
function entry(e: Data) {
  if (!hasId(e) || !date(e.date) || typeof e.label !== 'string') return false
  if (e.kind === 'meal') return macros.every((k) => Number.isFinite(e[k]))
  if (e.kind === 'steps') return Number.isFinite(e.steps)
  return e.kind === 'cardio' && Number.isFinite(e.minutes)
}
// Validate at the storage boundary. Keep the original payload, including any extra fields.
export function parseLog(raw: string): Log {
  const log: unknown = JSON.parse(raw)
  if (!object(log)) throw new Error('Unrecognised Formwork log')
  const { goals, active, cardio } = log
  if (
    !date(log.start) ||
    !(log.next === 0 || log.next === 1 || log.next === 2) ||
    !(log.rounds === 2 || log.rounds === 3) ||
    !(log.schedule === 0 || log.schedule === 1) ||
    !object(log.variants) ||
    !Object.values(log.variants).every((v) => typeof v === 'string') ||
    !object(goals) ||
    !metrics.every((k) => typeof goals[k] === 'number' && Number.isFinite(goals[k]) && goals[k] > 0) ||
    !list(log.measures, (m) => date(m.date) && measures.some((k) => Number.isFinite(m[k]))) ||
    !list(log.entries, entry) ||
    !list(log.history, (s) => session(s) && Number.isFinite(s.ms)) ||
    !(
      active === null ||
      (session(active) &&
        typeof active.index === 'number' &&
        Number.isInteger(active.index) &&
        active.exercises[active.index] &&
        timer(active.timer))
    ) ||
    !timer(cardio) ||
    (cardio !== null &&
      (!object(cardio) ||
        !date(cardio.date) ||
        typeof cardio.name !== 'string' ||
        !Number.isFinite(cardio.length)))
  )
    throw new Error('Unrecognised Formwork log')
  return log as Log
}

export type Copy = { slot: string; raw: string; time: number }
function snapshotStore<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('formwork.backups', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('copies')
    open.onerror = () => reject(new Error('Cannot open backups'))
    open.onblocked = () => {
      open.onsuccess = () => open.result.close()
      reject(new Error('Close other copies of Formwork'))
    }
    open.onsuccess = () => {
      const connection = open.result
      try {
        const tx = connection.transaction('copies', mode)
        const request = operation(tx.objectStore('copies'))
        tx.oncomplete = () => resolve(request.result)
        tx.onabort = () => reject(tx.error)
      } catch (error) {
        reject(error)
      } finally {
        connection.close()
      }
    }
  })
}
export const readCopies = () => snapshotStore<Copy[]>('readonly', (store) => store.getAll())
function saveCopy(slot: string, raw: string) {
  return snapshotStore('readwrite', (store) => store.put({ slot, raw, time: Date.now() }, slot))
}

type Snapshot = { log: Log | null; problem: string; generation: number }
let snapshot: Snapshot = { log: null, problem: '', generation: 0 }
let savedRaw: string | null | undefined
const listeners = new Set<() => void>()
export const getSnapshot = () => snapshot
export const getGeneration = () => snapshot.generation
export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
function publish(log: Log | null, problem = '', replaced = false) {
  snapshot = { log, problem, generation: snapshot.generation + Number(replaced) }
  listeners.forEach((fn) => fn())
}
export function safeToReload() {
  try {
    return !snapshot.problem && savedRaw != null && localStorage.getItem(KEY) === savedRaw
  } catch {
    return false
  }
}

// Save synchronously on each input, even if the Home Screen app is suspended immediately.
// A failed ordinary edit stays in memory. A failed deletion must never appear committed.
export function save(patch: Partial<Log>, atomic = false) {
  const { log } = snapshot
  if (!log) return false
  const next = { ...log, ...patch }
  let problem = ''
  try {
    if (localStorage.getItem(KEY) !== savedRaw)
      problem = 'The log changed elsewhere. Changes here are unsaved. Back them up before reloading.'
    else {
      const raw = JSON.stringify(next)
      localStorage.setItem(KEY, raw)
      savedRaw = raw
    }
  } catch {
    problem = 'Changes are only in memory. Retry or back up before leaving.'
  }
  if (problem && atomic) return false
  publish(next, problem)
  return !problem
}
export function loadLog() {
  try {
    savedRaw = localStorage.getItem(KEY)
    if (savedRaw === null) {
      publish(defaults())
      save({})
    } else publish(parseLog(savedRaw))
  } catch {
    publish(null)
  }
}

export function syncLog(event: StorageEvent) {
  if (event.key !== KEY && event.key !== null) return
  const { log, problem } = snapshot
  if (!log || problem) return
  try {
    const raw = localStorage.getItem(KEY)
    if (raw === savedRaw) return
    if (raw === null) throw new Error('Missing log')
    const next = parseLog(raw)
    savedRaw = raw
    publish(next, '', true)
  } catch {
    publish(log, 'The stored log is unavailable. Back up this copy before reloading.')
  }
}
export async function makeBackup() {
  const raw = JSON.stringify(snapshot.log)
  parseLog(raw)
  await saveCopy('manual', raw)
}
export async function restoreBackup(copy: Copy, signal: AbortSignal) {
  const restored = parseLog(copy.raw)
  const initial = snapshot,
    original = savedRaw
  if (original === undefined || localStorage.getItem(KEY) !== original)
    throw new Error('Log unavailable')
  const current = initial.problem ? JSON.stringify(initial.log) : original
  if (current !== null) await saveCopy(initial.log ? 'previous' : 'original-' + id(), current)
  if (signal.aborted || snapshot !== initial || localStorage.getItem(KEY) !== original)
    throw new Error('Log changed')
  localStorage.setItem(KEY, copy.raw)
  savedRaw = copy.raw
  publish(restored, '', true)
}

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useSyncExternalStore,
  type ReactNode,
  type PropsWithChildren,
} from 'react'
import { dayKey, type Entry, type Workout, type Measurement } from './model'
import { getSnapshot, save, subscribe } from './storage'
import { useOffline } from './offline'

export const navs = [
  ['overview', 'Today', 'today'],
  ['plan', 'Training', 'barbell'],
  ['nutrition', 'Nutrition', 'nutrition'],
  ['progress', 'Progress', 'bars'],
  ['history', 'History', 'history'],
] as const
type View = (typeof navs)[number][0] | 'session'
type Deleted<T> = { index: number; item: T }
const currentHash = () => location.hash.slice(1).split('/')[0]
function useScreenState() {
  const offline = useOffline()
  const { log, problem } = useSyncExternalStore(subscribe, getSnapshot)
  const [hash, setHash] = useState(currentHash)
  const view: View =
    hash === 'session' && log?.active
      ? 'session'
      : (navs.find(([key]) => key === hash)?.[0] ?? 'overview')
  const [dialog, setDialog] = useState<ReactNode>(null)
  const [message, setMessage] = useState('')
  const open = useCallback((node: ReactNode) => {
    setMessage('')
    setDialog(node)
  }, [])
  const close = useCallback(() => open(null), [open])
  const [today, setToday] = useState(dayKey)
  const [date, setDate] = useState(today)
  const [plan, setPlan] = useState<number | null>(null)
  const [month, setMonth] = useState(today.slice(0, 7) + '-01')
  const [filter, setFilter] = useState('')
  const [workouts, setWorkouts] = useState<Deleted<Workout>[]>([])
  const [entries, setEntries] = useState<Deleted<Entry>[]>([])
  const [measure, setMeasure] = useState<Measurement>('weight')
  const [weeks, setWeeks] = useState(12)
  const [lift, setLift] = useState('')
  const [estimated, setEstimated] = useState(false)
  function go(to: View, next: ReactNode = null) {
    if (currentHash() !== to) history.pushState(null, '', '#' + to)
    setHash(to)
    open(next)
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    const change = () => {
      setHash(currentHash())
      close()
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [close])
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), 3700)
    return () => clearTimeout(timer)
  }, [message])
  useEffect(() => {
    function tick() {
      const day = dayKey()
      if (day !== today) {
        setDate((old) => (old === today ? day : old))
        setToday(day)
      }
      const log = getSnapshot().log
      if (!log) return
      const { active, cardio } = log
      if (active?.timer?.end && active.timer.end <= Date.now()) {
        save({ active: { ...active, timer: null } })
        navigator.vibrate?.([60, 60, 60])
        setMessage((active.timer.label || 'Timer') + ' complete')
      }
      if (cardio?.end && !cardio.finished && cardio.end <= Date.now()) {
        save({ cardio: { ...cardio, finished: true } })
        setMessage('Cardio timer complete · Finish & log to save your session')
      }
    }
    const timer = setInterval(tick, 400)
    window.addEventListener('pageshow', tick)
    return () => {
      clearInterval(timer)
      window.removeEventListener('pageshow', tick)
    }
  }, [today])
  return {
    offline,
    log,
    problem,
    view,
    go,
    dialog,
    open,
    close,
    message,
    notify: setMessage,
    today,
    date,
    setDate,
    plan,
    setPlan,
    month,
    setMonth,
    filter,
    setFilter,
    workouts,
    setWorkouts,
    entries,
    setEntries,
    measure,
    setMeasure,
    weeks,
    setWeeks,
    lift,
    setLift,
    estimated,
    setEstimated,
  }
}
const Context = createContext<ReturnType<typeof useScreenState> | null>(null)
export function AppState({ children }: PropsWithChildren) {
  const state = useScreenState()
  return <Context.Provider value={state}>{children}</Context.Provider>
}
export function useApp() {
  const state = useContext(Context)
  if (!state) throw new Error('Missing app state')
  return state
}
export function useLog() {
  const { log } = useApp()
  if (!log) throw new Error('Log unavailable')
  return log
}
// Subscribe only ticking controls, keeping the rest of the screen stable while typing.
export function useClock() {
  const [, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 400)
    return () => clearInterval(timer)
  }, [])
}

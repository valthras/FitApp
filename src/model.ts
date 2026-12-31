import { METRICS, programs } from './plan'

export type Exercise = {
  name: string
  sets: number
  reps: [number, number]
  rest: [number, number]
  alternatives?: string[]
  side?: string
  isolation?: boolean
  pair?: boolean
  cue?: string
}
export type WorkoutPlan = {
  id: string
  focus: string
  short: string
  color: string
  exercises: Exercise[]
}
export type SetField = 'kg' | 'reps' | 'kg2' | 'reps2'
// Partial set inputs in an unfinished workout are stored as strings.
export type Row = Record<SetField, number | string> & { done: boolean }
export type SessionExercise = Exercise & { choice: string; rows: Row[] }
export type Timer = {
  end: number | null
  left: number
  total?: number
  label?: string
  sessionPaused?: boolean
}
export type Cardio = Timer & { date: string; name: string; length: number; finished?: boolean }
export type Session = {
  id: string
  p: number
  date: string
  exercises: SessionExercise[]
  elapsed: number
  running: number | null
  index: number
  timer: Timer | null
}
export type Workout = Session & { ms: number }
export const MEASURE = {
  weight: ['Body weight', 'kg'],
  waist: ['Waist', 'cm'],
  bf: ['Body fat', '%'],
} as const
export type Measurement = keyof typeof MEASURE
export const measures = Object.keys(MEASURE) as Measurement[]
export type Measure = { date: string } & Partial<Record<Measurement, number>>
export type Metric = keyof typeof METRICS
export const metrics = Object.keys(METRICS) as Metric[]
export const macros = ['calories', 'protein', 'carbs', 'fat'] as const
export type Goals = Record<Metric, number>
type EntryBase = { id: string; date: string; label: string }
export type Meal = EntryBase & { kind: 'meal' } & Omit<Goals, 'steps'>
export type Entry =
  Meal | (EntryBase & ({ kind: 'steps'; steps: number } | { kind: 'cardio'; minutes: number }))
export type Log = {
  start: string
  schedule: number
  next: number
  rounds: number
  core: boolean
  variants: Record<string, string>
  goals: Goals
  entries: Entry[]
  measures: Measure[]
  history: Workout[]
  active: Session | null
  cardio: Cardio | null
}

export const dayKey = (d = new Date()) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
export const dateObj = (k: string) => new Date(k + 'T12:00:00')
export function shift(key: string, n: number) {
  const d = dateObj(key)
  d.setDate(d.getDate() + n)
  return dayKey(d)
}
export const monday = (k: string) => shift(k, -((dateObj(k).getDay() + 6) % 7))
export const fmtDate = (
  k: string,
  options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' },
) => dateObj(k).toLocaleDateString('en-GB', options)
export const longDate = (date: string) =>
  fmtDate(date, { day: 'numeric', month: 'short', year: 'numeric' })
export const num = (n: number | string) => (Math.round(Number(n) * 10) / 10).toLocaleString('en-GB')
export function clock(sec: number) {
  sec = Math.max(0, Math.floor(sec))
  return (
    (sec >= 3600 ? Math.floor(sec / 3600) + ':' : '') +
    String(Math.floor(sec / 60) % 60).padStart(2, '0') +
    ':' +
    String(sec % 60).padStart(2, '0')
  )
}
export function id() {
  if (crypto.randomUUID) return crypto.randomUUID()
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), (part) => part.toString(16)).join('-')
}
export function defaults(): Log {
  return {
    start: dayKey(),
    schedule: 0,
    next: 0,
    rounds: 3,
    core: false,
    variants: {},
    goals: { calories: 2350, protein: 170, carbs: 245, fat: 70, steps: 9000 },
    entries: [],
    measures: [{ date: dayKey(), weight: 79.5, bf: 16 }],
    history: [],
    active: null,
    cardio: null,
  }
}
export const latest = (log: Log, key: Measurement, asOf = dayKey()) =>
  log.measures
    .filter((x) => x.date <= asOf && x[key] != null)
    .sort((a, b) => b.date.localeCompare(a.date))[0]
export function totals(log: Log, k: string): Goals {
  const values = { calories: 0, protein: 0, carbs: 0, fat: 0, steps: 0 }
  for (const entry of log.entries) {
    if (entry.date !== k) continue
    if (entry.kind === 'steps') values.steps += entry.steps
    if (entry.kind === 'meal') for (const m of macros) values[m] += entry[m]
  }
  return values
}
export function remaining(value: number, goal: number, unit: string) {
  const delta = Math.round((goal - value) * 10) / 10
  return delta === 0 ? 'Goal met' : num(Math.abs(delta)) + ' ' + unit + (delta > 0 ? ' left' : ' over')
}

export const range = (e: Exercise) =>
  e.reps.join('–') + ' reps' + (e.side ? '/' + e.side : e.pair ? ' each' : '')
export const restLabel = (e: Exercise) =>
  e.rest[0] === e.rest[1]
    ? e.rest[0] === 120
      ? '2 min'
      : e.rest[0] + ' sec'
    : e.rest[0] === 120
      ? '2–3 min'
      : '60–90 sec'
export const countSets = (xs: Exercise[]) =>
  xs.reduce((n, e) => n + ('rows' in e && Array.isArray(e.rows) ? e.rows.length : e.sets), 0)
export const completed = (a: Session) =>
  a.exercises.reduce((n, e) => n + e.rows.filter((r) => r.done).length, 0)
export const duration = (a: Session) => a.elapsed + (a.running ? Math.max(0, Date.now() - a.running) : 0)
export const activeTimer = (t: Timer | null) =>
  t ? (t.end ? Math.max(0, Math.ceil((t.end - Date.now()) / 1000)) : t.left) : 0
export function toggleTimer<T extends Timer>(timer: T): T {
  if (timer.end) return { ...timer, left: activeTimer(timer), end: null }
  return timer.left > 0 ? { ...timer, end: Date.now() + timer.left * 1000 } : timer
}
export const startTimer = (label: string, total: number): Timer => ({
  label,
  total,
  left: total,
  end: Date.now() + total * 1000,
})
export function lastFor(log: Log, p: number, j: number, name: string) {
  for (let i = log.history.length - 1; i >= 0; i--) {
    const s = log.history[i],
      e = s.exercises[j]
    if (s.p === p && e?.choice === name && e.rows.some((r) => r.done)) return e
  }
}
export function makeSession(log: Log, p: number): Session {
  return {
    id: id(),
    p,
    date: dayKey(),
    elapsed: 0,
    running: Date.now(),
    index: 0,
    timer: null,
    exercises: programs(log, p).map((e, j) => {
      const prior = lastFor(log, p, j, e.choice)
      return {
        ...e,
        rows: Array.from({ length: e.sets }, (_, k) => {
          const old = prior?.rows[k]?.done ? prior.rows[k] : null
          return {
            kg: old?.kg ?? '',
            reps: old?.reps ?? e.reps[0],
            kg2: old?.kg2 ?? '',
            reps2: old?.reps2 ?? e.reps[0],
            done: false,
          }
        }),
      }
    }),
  }
}
export const setText = (r: Row, pair?: boolean) =>
  num(r.kg) + ' kg × ' + r.reps + (pair ? ' / ' + num(r.kg2) + ' kg × ' + r.reps2 : '')

import { monday, shift, type Measure, type Measurement, type Workout } from './model'

// A paired round counts once for each arm exercise.
const muscles = [
  ['Chest', 'Chest', 'Quads', 'Back', 'Shoulders', 'Triceps', 'Core'],
  ['Hamstrings', 'Back', 'Shoulders', 'Hamstrings', 'Biceps', 'Core'],
  ['Chest', 'Chest', 'Back', 'Quads', 'Shoulders', 'Biceps'],
]
type Lift = { name: string; group: string; kg: number; reps: number }
export function lifts(s: Workout) {
  const result: Lift[] = []
  s.exercises.forEach((exercise, j) => {
    const group = muscles[s.p][j] || 'Other'
    for (const row of exercise.rows) {
      if (!row.done) continue
      result.push({
        name: exercise.pair ? 'Hammer curl' : exercise.choice,
        group,
        kg: Number(row.kg),
        reps: Number(row.reps),
      })
      if (exercise.pair)
        result.push({
          name: 'Cable tricep pushdown',
          group: 'Triceps',
          kg: Number(row.kg2),
          reps: Number(row.reps2),
        })
    }
  })
  return result
}
export function summary(s: Workout, history: Workout[]) {
  const now = lifts(s),
    old = history.slice(0, history.indexOf(s)).flatMap(lifts)
  const records = []
  for (const name of new Set(now.map((r) => r.name))) {
    const prior = old.filter((r) => r.name === name)
    if (!prior.length) continue
    const best = now.filter((r) => r.name === name).sort((a, b) => b.kg - a.kg || b.reps - a.reps)[0]
    const same = prior.filter((r) => r.kg === best.kg)
    const record = prior.every((r) => r.kg < best.kg)
      ? 'Load record'
      : same.length && same.every((r) => r.reps < best.reps)
        ? 'Rep record'
        : ''
    if (record) records.push({ name, record, best })
  }
  return { volume: now.reduce((n, r) => n + r.kg * r.reps, 0), records }
}
export const average = (xs: number[]) => xs.reduce((sum, n) => sum + n, 0) / xs.length
export function weekAverages(items: Measure[], key: Measurement) {
  const by = new Map<string, number[]>()
  for (const x of items) {
    const value = x[key]
    if (value == null) continue
    const k = monday(x.date)
    if (!by.has(k)) by.set(k, [])
    by.get(k)!.push(value)
  }
  return [...by]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, arr]) => ({ k, v: average(arr), n: arr.length }))
}
export function strengthTrend(
  sessions: { date: string; rows: Lift[] }[],
  name: string,
  estimated: boolean,
  today: string,
) {
  const byDay = new Map<string, number>(),
    groups = new Map<string, number>(),
    start = monday(today)
  let heaviest = 0
  for (const s of sessions) {
    for (const r of s.rows) {
      if (s.date >= start && s.date <= today) groups.set(r.group, (groups.get(r.group) || 0) + 1)
      if (r.name !== name) continue
      heaviest = Math.max(heaviest, r.kg)
      if (estimated && (!r.kg || r.reps < 1 || r.reps > 10)) continue
      const value = estimated && r.reps > 1 ? r.kg * (1 + r.reps / 30) : r.kg
      byDay.set(s.date, Math.max(byDay.get(s.date) || 0, value))
    }
  }
  return {
    groups,
    start,
    heaviest,
    points: [...byDay].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => ({ k, v })),
  }
}
// Compare adjacent periods, excluding days without a measurement.
export function difference<T extends { date: string }>(
  items: T[],
  today: string,
  value: (item: T) => number | undefined,
  aggregate = average,
) {
  const mid = shift(today, -13),
    start = shift(today, -27)
  const current: number[] = [],
    previous: number[] = []
  for (const item of items) {
    if (item.date < start || item.date > today) continue
    const n = value(item)
    if (n !== undefined && Number.isFinite(n)) (item.date >= mid ? current : previous).push(n)
  }
  if (!current.length || !previous.length) return null
  return Math.round((aggregate(current) - aggregate(previous)) * 10) / 10
}

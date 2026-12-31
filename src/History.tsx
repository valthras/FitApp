import { useRef, useLayoutEffect } from 'react'
import { Icon } from './Icon'
import { Button, Confirm, Empty, Head, Section, Sheet, Small } from './ui'
import { Backups } from './Settings'
import { DAYS, PROGRAM } from './plan'
import {
  dayKey,
  dateObj,
  fmtDate,
  longDate,
  clock,
  num,
  shift,
  setText,
  completed,
  countSets,
  type Workout,
} from './model'
import { summary } from './stats'
import { useApp, useLog } from './state'
import { save } from './storage'

function Calendar() {
  const { month, setMonth, today, filter, setFilter } = useApp()
  const log = useLog()
  function offset(n: number) {
    const date = dateObj(month)
    date.setMonth(date.getMonth() + n)
    return dayKey(date)
  }
  function move(step: number) {
    setMonth(offset(step))
    setFilter('')
  }
  const count = dateObj(shift(offset(1), -1)).getDate()
  const hits = new Set(log.history.map((s) => s.date))
  return (
    <section className="card month">
      <div className="week-top">
        <Small
          action="month"
          icon="chevron"
          label="Previous month"
          data-step="-1"
          onClick={() => move(-1)}
        />
        <h2>{fmtDate(month, { month: 'long', year: 'numeric' })}</h2>
        <Small
          action="month"
          icon="chevron"
          label="Next month"
          data-step="1"
          disabled={offset(1) > today}
          onClick={() => move(1)}
        />
      </div>
      <div className="days">
        {DAYS.map((d) => (
          <span key={d}>{d.slice(0, 2)}</span>
        ))}
        {Array.from({ length: count }, (_, i) => {
          const date = shift(month, i)
          const style = i === 0 ? { gridColumn: ((dateObj(date).getDay() + 6) % 7) + 1 } : undefined
          return hits.has(date) ? (
            <Button
              key={date}
              style={style}
              className={'hit ' + (filter === date ? 'picked' : '')}
              action="history-date"
              aria-label={'Workouts on ' + fmtDate(date)}
              aria-pressed={filter === date}
              data-date={date}
              onClick={() => setFilter(filter === date ? '' : date)}
            >
              {i + 1}
            </Button>
          ) : (
            <span key={date} style={style}>
              {i + 1}
            </span>
          )
        })}
      </div>
      <p className="muted">Select a training day to filter your log.</p>
    </section>
  )
}
function useSaveHistory() {
  const { notify } = useApp()
  return (history: Workout[]) => {
    if (save({ history }, true)) return true
    notify('Couldn’t update history. Check storage and try again.')
    return false
  }
}
function DeleteWorkout({ session }: { session: Workout }) {
  const log = useLog()
  const { workouts, setWorkouts, filter, setFilter, close, open } = useApp()
  const commit = useSaveHistory()
  function remove() {
    const index = log.history.findIndex((s) => s.id === session.id)
    if (index < 0) return
    const history = log.history.slice()
    const [item] = history.splice(index, 1)
    if (!commit(history)) return
    setWorkouts([...workouts, { index, item }])
    if (filter && !history.some((s) => s.date === filter)) setFilter('')
    close()
  }
  const sets = completed(session)
  return (
    <Confirm
      title="Delete workout?"
      action="confirm-delete-workout"
      label="Delete workout"
      onCancel={() => open(<WorkoutDetail session={session} />)}
      onConfirm={remove}
    >
      <p>
        <strong>
          Full Body {PROGRAM[session.p].id} · {longDate(session.date)}
        </strong>
        <br />
        {sets} working {sets === 1 ? 'set' : 'sets'} · {clock(session.ms / 1000)}
      </p>
      <p className="prior">
        This removes the session from History and progress charts. You can undo it in History until you
        reload.
      </p>
    </Confirm>
  )
}
export function WorkoutDetail({
  session: s,
  finished = false,
}: {
  session: Workout
  finished?: boolean
}) {
  const log = useLog(),
    { open } = useApp()
  const { volume, records } = summary(s, log.history)
  const name = 'Full Body ' + PROGRAM[s.p].id
  return (
    <Sheet title={finished ? 'Workout complete' : name}>
      <div className="detail-meta">
        {finished && name + ' · '}
        {fmtDate(s.date)}
        {finished && ' · Next up: Full Body ' + PROGRAM[log.next].id}
      </div>
      <div className="session-summary">
        <div>
          <b>{clock(s.ms / 1000)}</b>Duration
        </div>
        <div>
          <b>{completed(s)}</b>Sets
        </div>
        <div>
          <b>{num(volume)} kg</b>Volume
        </div>
      </div>
      <p className="muted">Volume uses the loads and reps entered for each movement.</p>
      {records.map(({ name, best, record }) => (
        <p className="prior" key={name}>
          <Icon name="bolt" /> <b>{record}</b>
          <br />
          {name} · {num(best.kg)} kg × {best.reps}
        </p>
      ))}
      {s.exercises
        .filter((e) => e.rows.some((r) => r.done))
        .map((e, j) => (
          <div className="history-ex" key={j}>
            <h3>{e.choice}</h3>
            {e.rows.map(
              (r, k) =>
                r.done && (
                  <div key={k}>
                    <span>Set {k + 1}</span>
                    <b>{setText(r, e.pair)}</b>
                  </div>
                ),
            )}
          </div>
        ))}
      {!finished && (
        <div className="form-foot">
          <Button
            action="delete-workout"
            className="btn danger"
            data-id={s.id}
            icon="trash"
            onClick={() => open(<DeleteWorkout session={s} />)}
          >
            Delete workout
          </Button>
        </div>
      )}
    </Sheet>
  )
}
export function History() {
  const log = useLog()
  const { filter, setFilter, workouts, setWorkouts, open, notify } = useApp()
  const commit = useSaveHistory()
  const removed = workouts.at(-1)
  const sessions = log.history.filter((s) => !filter || s.date === filter).reverse()
  const undoRef = useRef<HTMLButtonElement>(null)
  const previousCount = useRef(workouts.length)
  useLayoutEffect(() => {
    if (workouts.length > previousCount.current) undoRef.current?.focus()
    previousCount.current = workouts.length
  }, [workouts])
  function undo() {
    if (!removed) return
    const history = log.history.slice()
    history.splice(removed.index, 0, removed.item)
    if (!commit(history)) return
    setWorkouts(workouts.slice(0, -1))
    if (filter !== removed.item.date) setFilter('')
    notify('Workout restored')
  }
  return (
    <>
      <Head title="Session history" desc="Your completed workouts and working sets." />
      <div className="history-layout">
        <Calendar />
        <section>
          <Section title={filter ? fmtDate(filter) : 'All workouts'}>
            {filter ? (
              <Button action="history-date" className="text-btn" onClick={() => setFilter('')}>
                Show all
              </Button>
            ) : (
              !log.history.length &&
              !removed && (
                <Button action="backups" className="text-btn" onClick={() => open(<Backups />)}>
                  Check backups
                </Button>
              )
            )}
          </Section>
          {removed && (
            <div className="undo-line" role="status">
              <span>
                Deleted Full Body {PROGRAM[removed.item.p].id} · {fmtDate(removed.item.date)}
              </span>
              <Button
                ref={undoRef}
                action="undo-workout"
                className="text-btn"
                icon="repeat"
                onClick={undo}
              >
                Undo
              </Button>
            </div>
          )}
          <div className="card">
            {sessions.length ? (
              sessions.map((s) => (
                <Button
                  className="history-row"
                  key={s.id}
                  action="history-detail"
                  data-id={s.id}
                  onClick={() => open(<WorkoutDetail session={s} />)}
                >
                  <span className={'letter tone ' + PROGRAM[s.p].color}>{PROGRAM[s.p].id}</span>
                  <span className="grow">
                    <strong>Full Body {PROGRAM[s.p].id}</strong>
                    <small>
                      {fmtDate(s.date, {
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </small>
                  </span>
                  <span>
                    {completed(s)} / {countSets(s.exercises)} sets
                  </span>
                  <span className="hist-time">{clock(s.ms / 1000)}</span>
                  <Icon name="chevron" size={17} />
                </Button>
              ))
            ) : (
              <Empty icon="history" title="Your logbook starts here">
                Finish a workout to see your sets, reps, loads, and session time.
              </Empty>
            )}
          </div>
        </section>
      </div>
    </>
  )
}

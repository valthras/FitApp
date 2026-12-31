import { useRef } from 'react'
import { Icon } from './Icon'
import { Button, Confirm, Field, FormFoot, Head, Sheet, Small } from './ui'
import { WorkoutDetail } from './History'
import { PROGRAM } from './plan'
import {
  activeTimer,
  clock,
  completed,
  countSets,
  dayKey,
  duration,
  lastFor,
  range,
  restLabel,
  setText,
  startTimer,
  toggleTimer,
  type Row,
  type Session,
  type SetField,
  type Workout,
} from './model'
import { useApp, useClock, useLog } from './state'
import { save } from './storage'

function update(active: Session, patch: Partial<Session>) {
  return save({ active: { ...active, ...patch } })
}
function TimerForm({ warmup = false }: { warmup?: boolean }) {
  const { active } = useLog(),
    { close } = useApp()
  if (!active) return null
  return (
    <Sheet title={warmup ? 'Warm-up timer' : 'Rest timer'}>
      {warmup && (
        <p className="form-hint">
          Start with 2–3 minutes of light movement. Do 2–3 ramp-up sets on your first exercise.
        </p>
      )}
      <form
        id={warmup ? 'warmup-form' : 'rest-form'}
        onSubmit={(event) => {
          event.preventDefault()
          const seconds =
            Number(new FormData(event.currentTarget).get(warmup ? 'minutes' : 'seconds')) *
            (warmup ? 60 : 1)
          update(active, { timer: startTimer(warmup ? 'Warm-up' : 'Rest timer', seconds) })
          close()
        }}
      >
        {warmup ? (
          <Field
            label="Duration (minutes)"
            name="minutes"
            type="number"
            defaultValue={5}
            min={1}
            max={30}
            required
          />
        ) : (
          <Field
            label="Duration (seconds)"
            name="seconds"
            type="number"
            defaultValue={active.exercises[active.index].rest[0]}
            min={1}
            max={3600}
            required
          />
        )}
        <FormFoot>Start timer</FormFoot>
      </form>
    </Sheet>
  )
}
function SessionStats({ session: a }: { session: Session }) {
  const { open } = useApp()
  useClock()
  function pause() {
    let timer = a.timer
    if (a.running && timer?.end) timer = { ...toggleTimer(timer), sessionPaused: true }
    if (!a.running && timer?.sessionPaused) timer = { ...toggleTimer(timer), sessionPaused: false }
    update(a, { elapsed: duration(a), running: a.running ? null : Date.now(), timer })
  }
  return (
    <div className="session-stats card">
      <div>
        <span className="eyebrow">Session time</span>
        <strong id="elapsed">{clock(duration(a) / 1000)}</strong>
      </div>
      <Small
        action="pause-session"
        icon={a.running ? 'pause' : 'play'}
        label={a.running ? 'Pause workout' : 'Resume workout'}
        onClick={pause}
      />
      <div className="set-count">
        <span className="eyebrow">Working sets</span>
        <strong>
          {completed(a)}
          <small> / {countSets(a.exercises)}</small>
        </strong>
      </div>
      <Button action="warmup" icon="timer" onClick={() => open(<TimerForm warmup />)}>
        Warm-up
      </Button>
    </div>
  )
}
function RestTimer({ session }: { session: Session }) {
  const { open } = useApp()
  useClock()
  const t = session.timer
  const percent = t ? Math.min(100, (activeTimer(t) / Math.max(1, t.total || t.left)) * 100) : 0
  return (
    <div className={'card timer-panel ' + (t ? 'counting' : '')}>
      <span id="time-track" aria-hidden="true" style={{ width: percent + '%' }} />
      <span className="icon-box lime">
        <Icon name="timer" size={23} />
      </span>
      <div className="grow">
        <span className="eyebrow">{t?.label || 'Rest timer'}</span>
        <strong id="rest-clock">{clock(activeTimer(t))}</strong>
      </div>
      {t ? (
        <>
          <Small
            action="pause-rest"
            icon={t.end ? 'pause' : 'play'}
            label={t.end ? 'Pause timer' : 'Resume timer'}
            onClick={() => update(session, { timer: { ...toggleTimer(t), sessionPaused: false } })}
          />
          <Button
            action="add-time"
            onClick={() =>
              update(session, {
                timer: {
                  ...t,
                  total: (t.total || t.left) + 15,
                  left: t.left + 15,
                  end: t.end ? t.end + 15000 : null,
                },
              })
            }
          >
            +15s
          </Button>
          <Small
            action="skip-rest"
            icon="close"
            label="Dismiss timer"
            onClick={() => update(session, { timer: null })}
          />
        </>
      ) : (
        <Button action="rest" icon="play" onClick={() => open(<TimerForm />)}>
          Start rest
        </Button>
      )}
    </div>
  )
}
function Finish() {
  const log = useLog(),
    a = log.active
  const { close, go, setFilter, setPlan, setMonth } = useApp()
  if (!a) return null
  const session = a
  function finish() {
    const s: Workout = { ...session, ms: duration(session), date: dayKey(), running: null, timer: null }
    const ok = save({ history: [...log.history, s], next: (session.p + 1) % 3, active: null })
    setPlan(null)
    setFilter('')
    setMonth(s.date.slice(0, 7) + '-01')
    go('history', ok ? <WorkoutDetail session={s} finished /> : null)
  }
  return (
    <Sheet title="Finish workout?">
      <p>
        You logged{' '}
        <strong>
          {completed(a)} of {countSets(a.exercises)} sets
        </strong>{' '}
        in {clock(duration(a) / 1000)}. Saving adds this session to your logbook and moves the rotation
        to Full Body {PROGRAM[(a.p + 1) % 3].id}.
      </p>
      <div className="form-foot">
        <Button action="close" onClick={close}>
          Keep training
        </Button>
        <Button action="save-session" className="btn primary" icon="check" onClick={finish}>
          Save workout
        </Button>
      </div>
    </Sheet>
  )
}

function SetRow({
  session: a,
  k,
  next,
  previous,
}: {
  session: Session
  k: number
  next: number
  previous?: Row
}) {
  const { notify } = useApp()
  const ref = useRef<HTMLTableRowElement>(null)
  const i = a.index,
    e = a.exercises[i],
    row = e.rows[k]
  function edit(patch: Partial<Row>, extra: Partial<Session> = {}) {
    const rows = e.rows.slice()
    rows[k] = { ...row, ...patch }
    const exercises = a.exercises.slice()
    exercises[i] = { ...e, rows }
    return update(a, { exercises, ...extra })
  }
  function field(key: SetField, label: string) {
    const reps = key.startsWith('reps')
    const input = (
      <input
        type="number"
        inputMode={reps ? 'numeric' : 'decimal'}
        step={reps ? 1 : 0.01}
        min={reps ? 1 : 0}
        max={reps ? 1000 : 3000}
        data-row={k}
        data-ex={i}
        data-val={key}
        aria-label={label + ' set ' + (k + 1)}
        value={row[key] ?? ''}
        placeholder="0"
        readOnly={row.done}
        onChange={(event) => edit({ [key]: event.target.value })}
      />
    )
    if (row.done || !reps) return input
    const step = (delta: number) => (
      <Small
        action="rep-step"
        icon={delta > 0 ? 'plus' : 'minus'}
        label={(delta > 0 ? 'Increase ' : 'Decrease ') + label.toLowerCase() + ' for set ' + (k + 1)}
        data-ex={i}
        data-k={k}
        data-key={key}
        data-delta={delta}
        onClick={() => edit({ [key]: Math.max(1, Math.min(1000, Number(row[key] || 0) + delta)) })}
      />
    )
    return (
      <div className="rep-stepper">
        {step(-1)}
        {input}
        {step(1)}
      </div>
    )
  }
  function toggle() {
    if (row.done) {
      edit({ done: false })
      return
    }
    for (const el of ref.current!.querySelectorAll('input')) {
      if (!el.checkValidity() || (el.dataset.val?.startsWith('reps') && !el.value)) {
        el.focus()
        notify('Enter a valid load and rep count for this set.')
        return
      }
    }
    const done = { ...row, kg: Number(row.kg || 0), reps: Number(row.reps), done: true }
    if (e.pair) {
      done.kg2 = Number(row.kg2 || 0)
      done.reps2 = Number(row.reps2)
    }
    if (edit(done, { running: a.running || Date.now(), timer: startTimer('Rest timer', e.rest[0]) }))
      navigator.vibrate?.(16)
  }
  return (
    <>
      <tr ref={ref} className={row.done ? 'logged' : k === next ? 'up-next' : ''}>
        <td>{k + 1}</td>
        <td>{field('kg', 'Load')}</td>
        <td>{field('reps', 'Reps')}</td>
        {e.pair && (
          <>
            <td>{field('kg2', 'Pushdown load')}</td>
            <td>{field('reps2', 'Pushdown reps')}</td>
          </>
        )}
        <td>
          <Button
            action="set"
            className={'log-set ' + (row.done ? 'checked' : '')}
            data-k={k}
            aria-label={(row.done ? 'Undo' : 'Log') + ' set ' + (k + 1)}
            aria-pressed={row.done}
            onClick={toggle}
          >
            <Icon name="check" />
          </Button>
        </td>
      </tr>
      {previous?.done && (
        <tr className="prior-row">
          <td colSpan={e.pair ? 6 : 4}>Last time · {setText(previous, e.pair)}</td>
        </tr>
      )}
    </>
  )
}

export function WorkoutScreen() {
  const log = useLog()
  const { notify, open, go } = useApp()
  const swipe = useRef<{ x: number; y: number } | null>(null)
  const a = log.active!
  const i = a.index,
    e = a.exercises[i],
    p = PROGRAM[a.p],
    prior = lastFor(log, a.p, i, e.choice)
  const next = e.rows.findIndex((row) => !row.done)
  const guidance =
    prior?.rows.filter((x) => x.done).length === e.sets &&
    prior.rows.every((x) => Number(x.reps) >= e.reps[1] && (!e.pair || Number(x.reps2) >= e.reps[1]))
  function pick(j: number) {
    if (!a.exercises[j]) return
    update(a, { index: j })
    window.scrollTo(0, 0)
  }
  function finish() {
    if (!completed(a)) {
      notify('Log at least one working set before finishing.')
      return
    }
    open(<Finish />)
  }
  function discard() {
    const ok = save({ active: null })
    go('overview')
    if (ok) notify('Session discarded')
  }
  return (
    <>
      <Head title={'Full Body ' + p.id}>
        <Button action="finish" icon="check" onClick={finish}>
          Finish workout
        </Button>
      </Head>
      <SessionStats session={a} />
      <div className="exercise-path">
        {a.exercises.map((ex, j) => (
          <Button
            action="pick-ex"
            key={j}
            data-j={j}
            aria-label={`Exercise ${j + 1}: ${ex.choice}`}
            aria-current={i === j ? 'step' : 'false'}
            className={ex.rows.every((r) => r.done) ? 'complete' : ''}
            onClick={() => pick(j)}
          >
            <span />
          </Button>
        ))}
      </div>
      <div className="session-grid">
        <div className="card exercise-list">
          <h3>Exercises</h3>
          {a.exercises.map((ex, j) => (
            <Button
              action="pick-ex"
              key={j}
              data-j={j}
              className={'exercise-link ' + (i === j ? 'on' : '')}
              onClick={() => pick(j)}
            >
              <span>
                {ex.rows.every((r) => r.done) ? (
                  <Icon name="check" size={15} />
                ) : (
                  String(j + 1).padStart(2, '0')
                )}
              </span>
              <span>{ex.choice}</span>
            </Button>
          ))}
        </div>
        <div
          className={'card exercise-work ' + p.color}
          onTouchStart={(ev) => {
            const point = ev.touches[0]
            swipe.current =
              ev.touches.length === 1 &&
              point.clientX > 28 &&
              point.clientX < innerWidth - 28 &&
              !(ev.target as Element).closest('button,input,select,label,.set-table-wrap')
                ? { x: point.clientX, y: point.clientY }
                : null
          }}
          onTouchEnd={(ev) => {
            if (!swipe.current) return
            const dx = ev.changedTouches[0].clientX - swipe.current.x,
              dy = ev.changedTouches[0].clientY - swipe.current.y
            swipe.current = null
            if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) pick(i - Math.sign(dx))
          }}
        >
          <span className="day-label">
            Exercise {i + 1} of {a.exercises.length}
          </span>
          <h2>{e.choice}</h2>
          <label className="exercise-picker">
            <span>{e.choice}</span>
            <Icon name="down" size={20} />
            <select
              id="session-exercise"
              aria-label="Choose exercise"
              value={i}
              onChange={(ev) => pick(Number(ev.target.value))}
            >
              {a.exercises.map((ex, j) => (
                <option key={j} value={j}>
                  {j + 1}. {ex.choice}
                  {ex.rows.every((r) => r.done) ? ' ✓' : ''}
                </option>
              ))}
            </select>
          </label>
          <div className="detail-meta">
            {e.sets} sets × {range(e)} · {e.isolation ? '0–1' : '1–2'} RIR
          </div>
          {e.cue && <p className="exercise-cue">{e.cue}</p>}
          {guidance && (
            <p className="prior">
              You reached the top of the range last time. Consider adding 2–2.5 kg if form stays crisp.
            </p>
          )}
          <div className="set-table-wrap" key={i}>
            <table className="sets">
              <thead>
                <tr>
                  <th>Set</th>
                  <th>{e.pair ? 'Curl kg' : 'Load (kg)'}</th>
                  <th>Reps</th>
                  {e.pair && (
                    <>
                      <th>Pushdown kg</th>
                      <th>Reps</th>
                    </>
                  )}
                  <th>Log</th>
                </tr>
              </thead>
              <tbody>
                {e.rows.map((_, k) => (
                  <SetRow key={k} k={k} next={next} session={a} previous={prior?.rows[k]} />
                ))}
              </tbody>
            </table>
          </div>
          <div className="work-foot">
            <span>
              <Icon name="timer" size={16} /> Rest {restLabel(e)}
            </span>
            {i < a.exercises.length - 1 ? (
              <Button action="pick-ex" data-j={i + 1} onClick={() => pick(i + 1)}>
                Next exercise
              </Button>
            ) : (
              <Button action="finish" icon="check" onClick={finish}>
                Review workout
              </Button>
            )}
          </div>
        </div>
      </div>
      <RestTimer session={a} />
      <Button
        className="text-btn subdued"
        action="discard"
        onClick={() =>
          open(
            <Confirm
              title="Discard this session?"
              action="confirm-discard"
              label="Discard session"
              onConfirm={discard}
            >
              <p>The unfinished set log and timers will be cleared.</p>
            </Confirm>,
          )
        }
      >
        Discard session
      </Button>
    </>
  )
}

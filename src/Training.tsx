import { Icon } from './Icon'
import { Button, FormFoot, Head, Section, Select, Sheet, Small, Tab } from './ui'
import { DAYS, PROGRAM, programs } from './plan'
import { completed, countSets, fmtDate, makeSession, monday, range, restLabel, shift } from './model'
import { useApp, useLog } from './state'
import { save } from './storage'
import { GoalsDialog, LogDialog, MetricCard } from './Nutrition'
import { InstallTip } from './Settings'
import artwork from './workout.webp'

function Start({ index, plan = false }: { index: number; plan?: boolean }) {
  const log = useLog()
  const { go } = useApp()
  function start() {
    if (!log.active) save({ active: makeSession(log, index) })
    go('session')
  }
  return (
    <Button className="btn primary" icon="play" action="start" data-p={index} onClick={start}>
      {log.active ? (plan ? 'Resume active workout' : 'Resume workout') : 'Start workout'}
    </Button>
  )
}
function Hero() {
  const log = useLog()
  const { active } = log
  const index = active?.p ?? log.next,
    p = PROGRAM[index]
  return (
    <article className={'hero ' + p.color}>
      <img className="hero-art" alt="" src={artwork} />
      <div className="hero-content">
        <span className="hero-tag">
          <Icon name="barbell" size={16} /> {active ? 'Workout in progress' : 'Next workout'}
        </span>
        <h2>Full Body {p.id}</h2>
        <p>{p.focus}</p>
        <div className="hero-meta">
          <span>
            <Icon name="clock" size={16} />{' '}
            {active ? completed(active) + ' / ' + countSets(active.exercises) + ' sets' : '55–60 min'}
          </span>
          <em />
          <span>
            <Icon name="layers" size={16} />{' '}
            {active ? active.exercises.length : programs(log, index).length} exercises
          </span>
        </div>
        <Start index={index} />
      </div>
    </article>
  )
}
function Schedule() {
  const { close } = useApp()
  const { schedule } = useLog()
  return (
    <Sheet title="Training schedule">
      <form
        id="schedule-form"
        onSubmit={(e) => {
          e.preventDefault()
          save({ schedule: Number(new FormData(e.currentTarget).get('schedule')) })
          close()
        }}
      >
        <p className="form-hint">
          Choose your usual training days. Your A/B/C rotation advances when you finish a session.
        </p>
        {['Monday · Wednesday · Friday', 'Tuesday · Thursday · Saturday'].map((l, i) => (
          <label key={l} className="radio-row">
            <input type="radio" name="schedule" value={i} defaultChecked={i === schedule} /> {l}
          </label>
        ))}
        <FormFoot>Save schedule</FormFoot>
      </form>
    </Sheet>
  )
}
function Weekly() {
  const { schedule, history } = useLog()
  const { open, today } = useApp()
  const start = monday(today),
    end = shift(start, 6)
  const sessions = history.filter((x) => x.date >= start && x.date <= end)
  return (
    <article className="card week-card">
      <div className="week-top">
        <h2>This week</h2>
        <Small
          icon="settings"
          action="schedule"
          label="Change training schedule"
          onClick={() => open(<Schedule />)}
        />
      </div>
      <div className="week-summary">
        <div className="ring-icon">
          <svg className="week-ring" aria-hidden="true" viewBox="0 0 84 84">
            {[0, 1, 2].map((n) => (
              <circle
                key={n}
                cx="42"
                cy="42"
                r="34"
                pathLength="300"
                fill="none"
                stroke={n < sessions.length ? 'var(--accent)' : 'var(--soft-accent)'}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray="86 214"
                transform={'rotate(' + (-82 + n * 120) + ' 42 42)'}
              />
            ))}
          </svg>
          <Icon name="barbell" size={29} />
        </div>
        <div>
          <div className="week-total">
            <strong>{sessions.length}</strong>
            <span> / 3</span>
          </div>
          <p>workouts completed</p>
        </div>
      </div>
      <div className="week-days">
        {DAYS.map((day, i) => {
          const date = shift(start, i),
            hit = sessions.some((s) => s.date === date),
            planned = (schedule ? [1, 3, 5] : [0, 2, 4]).includes(i)
          const title =
            fmtDate(date, { weekday: 'long', month: 'long', day: 'numeric' }) +
            ' · ' +
            (hit ? 'Workout logged' : planned ? 'Training day' : 'Rest day')
          return (
            <div
              key={day}
              className={`week-day ${date === today ? 'current' : ''} ${hit ? 'complete' : planned ? 'planned' : ''}`}
              title={title}
              aria-label={title}
            >
              <span>{day[0]}</span>
              <strong>{hit ? <Icon name="check" size={16} /> : Number(date.slice(-2))}</strong>
              <i />
            </div>
          )
        })}
      </div>
    </article>
  )
}
export function Today() {
  const log = useLog()
  const { go, open, setPlan, today } = useApp()
  const next = log.active?.p ?? log.next
  function viewPlan(i: number) {
    setPlan(i)
    go('plan')
  }
  return (
    <>
      <div className="page-head today-head">
        <div>
          <p className="today-date">
            {fmtDate(today, { weekday: 'long', month: 'long', day: 'numeric' })}
          </p>
          <h1>Today</h1>
        </div>
        <Button className="btn light" icon="plus" action="quick" onClick={() => open(<LogDialog />)}>
          Quick log
        </Button>
      </div>
      <div className="hero-grid">
        <Hero />
        <Weekly />
      </div>
      <InstallTip />
      <Section title="Daily snapshot">
        <Button
          action="goals"
          className="text-btn"
          icon="settings"
          onClick={() => open(<GoalsDialog />)}
        >
          Targets
        </Button>
      </Section>
      <div className="metric-grid">
        {(['calories', 'protein', 'steps', 'weight'] as const).map((metric) => (
          <MetricCard key={metric} metric={metric} date={today} />
        ))}
      </div>
      <div className="overview-lower">
        <section>
          <Section title="Training rotation">
            <Button action="plan" className="text-btn" onClick={() => viewPlan(next)}>
              View plan
            </Button>
          </Section>
          <div className="card split-list">
            {PROGRAM.map((p, i) => (
              <Button
                action="show-day"
                className={'split-card tone ' + p.color}
                data-p={i}
                key={p.id}
                onClick={() => viewPlan(i)}
              >
                <span className="session-tile">{p.id}</span>
                <span className="split-copy">
                  <strong>Full Body {p.id}</strong>
                  <span className="focus">{p.focus}</span>
                </span>
                {next === i && (
                  <span className="pill active-pill">{log.active ? 'In session' : 'Up next'}</span>
                )}
                <span className="split-count">{countSets(programs(log, i))} sets</span>
                <Icon name="chevron" size={16} />
              </Button>
            ))}
          </div>
        </section>
        <section>
          <Section title="Your goal" />
          <a className="card overview-goal" data-action="navigate" href="#progress">
            <div className="goal-top">
              <span className="goal-icon">
                <Icon name="target" size={22} />
              </span>
              <h3>Body recomposition</h3>
              <Icon name="chevron" size={16} />
            </div>
            <div className="goal-line">
              <span>Target weight</span>
              <strong>
                77 <small>kg</small>
              </strong>
            </div>
            <div className="goal-line">
              <span>Target body fat</span>
              <strong>
                12–13<small>%</small>
              </strong>
            </div>
          </a>
        </section>
      </div>
    </>
  )
}

export function Plan() {
  const log = useLog()
  const { plan, setPlan } = useApp()
  const i = plan ?? log.active?.p ?? log.next,
    p = PROGRAM[i],
    exercises = programs(log, i)
  return (
    <>
      <Head title="Training plan" desc="Three full-body sessions with chest priority." />
      <div className="tab-row" role="group" aria-label="Select workout">
        {PROGRAM.map((x, j) => (
          <Tab key={x.id} action="pick-day" data-p={j} selected={i === j} onClick={() => setPlan(j)}>
            Full Body {x.id}
          </Tab>
        ))}
      </div>
      <div className={'card plan-table ' + p.color} key={i}>
        <div className="plan-header">
          <div className={'day-label tone ' + p.color}>Session {p.id}</div>
          <h2>{p.focus}</h2>
          <div className="detail-meta">
            <Icon name="clock" size={16} /> 55–60 min <span>·</span> {countSets(exercises)} working sets
          </div>
        </div>
        {exercises.map((e, j) => {
          const choiceKey = i + '-' + j
          return (
            <details className="exercise-detail" key={choiceKey}>
              <summary>
                <span className="row-index">{String(j + 1).padStart(2, '0')}</span>
                <span className="ex-title">
                  <strong>{e.choice}</strong>
                  <small>
                    {e.sets} sets × {range(e)}
                  </small>
                </span>
                <span className="rest-col">
                  <Icon name="timer" size={15} /> {restLabel(e)}
                </span>
                <Icon name="down" size={16} />
              </summary>
              <div className="ex-info">
                {e.cue && <p>{e.cue}</p>}
                <p>
                  {e.isolation ? '0–1' : '1–2'} reps in reserve · Rest {restLabel(e)}
                  {e.pair ? ' after both movements' : ''}.
                </p>
                {e.alternatives && (
                  <label>
                    Exercise choice
                    <Select
                      data-choice={choiceKey}
                      value={e.choice}
                      onChange={(event) =>
                        save({ variants: { ...log.variants, [choiceKey]: event.target.value } })
                      }
                    >
                      {[e.name, ...e.alternatives].map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </Select>
                  </label>
                )}
              </div>
            </details>
          )
        })}
        <div className="plan-footer">
          {i === 0 ? (
            <label className="inline-choice">
              <input
                type="checkbox"
                id="optional-core"
                checked={log.core}
                onChange={(e) => save({ core: e.target.checked })}
              />{' '}
              Add 3 optional core sets
            </label>
          ) : i === 2 ? (
            <label className="inline-choice">
              Superset rounds{' '}
              <Select
                id="rounds"
                value={log.rounds}
                onChange={(e) => save({ rounds: Number(e.target.value) })}
              >
                <option>2</option>
                <option>3</option>
              </Select>
            </label>
          ) : (
            <span className="muted">Chest recovery day</span>
          )}
          <Start index={i} plan />
        </div>
      </div>
    </>
  )
}

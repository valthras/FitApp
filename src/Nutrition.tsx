import { Fragment, useState, useRef, useEffect, type CSSProperties, type SubmitEvent } from 'react'
import { Icon } from './Icon'
import {
  Button,
  Confirm,
  Empty,
  Field,
  FormFoot,
  Head,
  Section,
  Select,
  Sheet,
  Small,
  Tab,
  Track,
} from './ui'
import { METRICS } from './plan'
import {
  activeTimer,
  clock,
  id,
  latest,
  macros,
  MEASURE,
  measures,
  metrics,
  num,
  remaining,
  shift,
  toggleTimer,
  totals,
  type Entry,
  type Meal,
  type Metric,
  type Measure,
} from './model'
import { useApp, useClock, useLog } from './state'
import { save } from './storage'

type Kind = 'meal' | 'steps' | 'body'
export function MetricCard({ metric, date }: { metric: Metric | 'weight'; date: string }) {
  const log = useLog(),
    { open } = useApp()
  const weight = metric === 'weight'
  const m = weight
    ? { name: 'Body weight', unit: 'kg', color: 'orange', icon: 'weight' as const }
    : METRICS[metric]
  const value = weight ? latest(log, 'weight', date)?.weight : totals(log, date)[metric]
  const goal = weight ? 77 : log.goals[metric]
  const percent = weight ? ((79.5 - (value ?? 79.5)) / 2.5) * 100 : ((value ?? 0) / goal) * 100
  const kind = weight ? 'body' : metric === 'steps' ? 'steps' : 'meal'
  return (
    <article className={'card metric tone ' + m.color}>
      <div className="metric-head">
        <span className="metric-icon">
          <Icon name={m.icon} size={20} />
        </span>
        <h3>{m.name}</h3>
        <Small
          action="log"
          icon="plus"
          label={'Log ' + m.name}
          data-kind={kind}
          data-field={metric}
          onClick={() => open(<LogDialog initial={kind} focus={metric} />)}
        />
      </div>
      <div className="metric-number">
        {value == null ? '—' : num(value)} <span>{m.unit}</span>
      </div>
      <div className="metric-target" title={`Goal · ${num(goal)} ${m.unit}`}>
        {weight ? 'Goal · ' + num(goal) + ' kg' : remaining(value ?? 0, goal, m.unit)}
      </div>
      <Track percent={percent} />
    </article>
  )
}
function metricLabel(k: Metric) {
  return METRICS[k].name + ' (' + METRICS[k].unit + ')'
}
export function GoalsDialog() {
  const { goals } = useLog(),
    { close, notify } = useApp()
  return (
    <Sheet title="Daily targets">
      <p className="form-hint">Choose the daily values used by your counters.</p>
      <form
        id="goal-form"
        onSubmit={(event) => {
          event.preventDefault()
          const form = new FormData(event.currentTarget),
            next = { ...goals }
          for (const k of metrics) next[k] = Number(form.get(k))
          close()
          if (save({ goals: next })) notify('Daily targets updated')
        }}
      >
        <div className="form-grid">
          {metrics.map((k) => (
            <Fragment key={k}>
              <Field
                label={metricLabel(k)}
                name={k}
                type="number"
                defaultValue={goals[k]}
                min={1}
                max={200000}
                required
              />
              <span className="range-hint">
                Plan range
                <br />
                <b>{METRICS[k].range}</b>
              </span>
            </Fragment>
          ))}
        </div>
        <FormFoot>Save targets</FormFoot>
      </form>
    </Sheet>
  )
}
function mealText(e: Meal) {
  return `${num(e.calories)} kcal · ${num(e.protein)} g protein · ${num(e.carbs)} g carbs · ${num(e.fat)} g fat`
}
function MealFields() {
  const { entries } = useLog()
  const recent = new Map<string, Meal>()
  for (let i = entries.length - 1; i >= 0 && recent.size < 12; i--) {
    const e = entries[i]
    if (e.kind === 'meal') {
      const key = JSON.stringify([e.label, ...macros.map((k) => e[k])])
      if (!recent.has(key)) recent.set(key, e)
    }
  }
  const meals = Array.from(recent.values())
  const [repeat, setRepeat] = useState('')
  const selected = repeat ? meals[Number(repeat)] : undefined
  return (
    <>
      {!!meals.length && (
        <label>
          Repeat a recent meal
          <Select id="recent-meal" value={repeat} onChange={(event) => setRepeat(event.target.value)}>
            <option value="">Choose a meal…</option>
            {meals.map((e, i) => (
              <option key={e.id} value={i}>
                {e.label} · {num(e.calories)} kcal · {num(e.protein)} g protein
              </option>
            ))}
          </Select>
        </label>
      )}
      <Fragment key={repeat}>
        <Field
          name="label"
          label="Meal name"
          defaultValue={selected?.label}
          placeholder="e.g. Lunch"
          maxLength={80}
        />
        <div className="form-grid">
          {macros.map((k) => (
            <Field
              key={k}
              type="number"
              name={k}
              label={metricLabel(k)}
              defaultValue={selected?.[k]}
              inputMode="decimal"
              step="any"
              min={0}
              max={20000}
              placeholder="0"
            />
          ))}
        </div>
      </Fragment>
    </>
  )
}
function StepFields({ date }: { date: string }) {
  const [steps, setSteps] = useState('')
  const log = useLog()
  return (
    <>
      <Field
        name="steps"
        label="Steps to add"
        type="number"
        min={1}
        step={1}
        max={200000}
        value={steps}
        onChange={(e) => setSteps(e.target.value)}
        placeholder="e.g. 2,000"
        required
      />
      <div className="quick-amounts">
        {[500, 1000, 2000].map((n) => (
          <Button
            key={n}
            action="step-add"
            data-n={n}
            onClick={() => setSteps(String(Number(steps) + n))}
          >
            +{num(n)}
          </Button>
        ))}
      </div>
      <p className="muted">Already logged for this day: {num(totals(log, date).steps)} steps.</p>
    </>
  )
}
export function LogDialog({
  initial = 'meal',
  focus,
  day,
}: {
  initial?: Kind
  focus?: string
  day?: string
}) {
  const log = useLog()
  const { date, setDate, today, view, notify, close } = useApp()
  const [kind, pick] = useState(initial)
  const [k, setDay] = useState(day ?? (view === 'nutrition' ? date : today))
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (focus) form.current?.querySelector<HTMLInputElement>('[name="' + focus + '"]')?.focus()
  }, [focus])
  const old = log.measures.find((m) => m.date === k)
  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    let ok
    if (kind === 'body') {
      const next: Measure = { ...old, date: k }
      const fields = measures.filter((key) => data.get(key) !== '')
      if (!fields.length) return notify('Add at least one measurement.')
      for (const key of fields) next[key] = Number(data.get(key))
      ok = save({ measures: [...log.measures.filter((x) => x.date !== k), next] })
    } else {
      let entry: Entry
      if (kind === 'meal') {
        const meal: Meal = {
          id: id(),
          date: k,
          kind,
          label: String(data.get('label')).trim() || 'Meal',
          calories: 0,
          protein: 0,
          carbs: 0,
          fat: 0,
        }
        for (const key of macros) meal[key] = Number(data.get(key))
        if (!macros.some((key) => meal[key] > 0)) return notify('Add calories or at least one macro.')
        entry = meal
      } else entry = { id: id(), date: k, kind, label: 'Steps', steps: Number(data.get('steps')) }
      ok = save({ entries: [...log.entries, entry] })
    }
    if (view === 'nutrition') setDate(k)
    close()
    if (ok)
      notify(kind === 'body' ? 'Measurement saved' : kind === 'meal' ? 'Meal logged' : 'Steps added')
  }
  return (
    <Sheet title="Quick log">
      <div className="tab-row small-tabs">
        {(['meal', 'steps', 'body'] as const).map((key) => (
          <Tab
            action="log"
            key={key}
            selected={key === kind}
            data-kind={key}
            data-date={k}
            onClick={() => pick(key)}
          >
            {key[0].toUpperCase() + key.slice(1)}
          </Tab>
        ))}
      </div>
      <form id="log-form" data-kind={kind} ref={form} onSubmit={submit}>
        <Field
          name="date"
          label="Date"
          type="date"
          required
          value={k}
          max={today}
          onChange={(event) => setDay(event.target.value)}
        />
        {kind === 'meal' ? (
          <MealFields />
        ) : kind === 'steps' ? (
          <StepFields date={k} />
        ) : (
          <>
            <p className="form-hint">One check-in per day. Blank fields keep existing measurements.</p>
            <div className="form-grid" key={k}>
              {measures.map((key) => (
                <Field
                  name={key}
                  key={key}
                  label={MEASURE[key][0] + ' (' + MEASURE[key][1] + ')'}
                  type="number"
                  inputMode="decimal"
                  step="any"
                  defaultValue={old?.[key]}
                  min={0.1}
                  max={key === 'bf' ? 100 : 700}
                  placeholder="—"
                />
              ))}
            </div>
          </>
        )}
        <FormFoot>
          {kind === 'body' ? 'Save measurement' : kind === 'steps' ? 'Add steps' : 'Log meal'}
        </FormFoot>
      </form>
    </Sheet>
  )
}

function NutritionPanel() {
  const log = useLog()
  const { date, open } = useApp()
  const daily = totals(log, date),
    target = log.goals.calories
  const days = Array.from({ length: 7 }, (_, i) => shift(date, -i))
    .filter((k) => log.entries.some((e) => e.date === k && e.kind === 'meal'))
    .map((k) => totals(log, k))
  const average = (k: Metric) => num(days.reduce((n, d) => n + d[k], 0) / days.length)
  return (
    <section className="card nutrition-panel">
      <div className="energy pink">
        <div
          className="dial"
          style={{ '--pct': Math.min(100, (100 * daily.calories) / target) + '%' } as CSSProperties}
        >
          <div>
            <Icon name="flame" size={22} />
            <strong>{num(daily.calories)}</strong>
            <small>kcal eaten</small>
          </div>
        </div>
        <div>
          <h2>{remaining(daily.calories, target, 'kcal')}</h2>
          <p className="muted">Goal · {num(target)} kcal</p>
          <Button
            action="log"
            data-kind="meal"
            className="btn primary"
            icon="plus"
            onClick={() => open(<LogDialog />)}
          >
            Log meal
          </Button>
        </div>
      </div>
      <div className="macros">
        {macros.slice(1).map((k) => {
          const m = METRICS[k]
          return (
            <Button
              key={k}
              action="log"
              className={'macro ' + m.color}
              data-kind="meal"
              data-field={k}
              onClick={() => open(<LogDialog focus={k} />)}
            >
              <span className="metric-icon">
                <Icon name={m.icon} />
              </span>
              <span className="grow">
                <strong>{m.name}</strong> · {num(daily[k])} / {num(log.goals[k])} g
                <Track percent={(100 * daily[k]) / log.goals[k]} />
              </span>
              <span>{remaining(daily[k], log.goals[k], 'g')}</span>
            </Button>
          )
        })}
      </div>
      <div className="week-note">
        <Icon name="calendar" size={17} />
        <span>
          <b>7-day average</b> ·{' '}
          {days.length
            ? `${average('calories')} kcal · ${average('protein')} g protein · ${days.length} of 7 days logged`
            : 'No meals logged in this period'}
        </span>
      </div>
    </section>
  )
}

function CardioDialog() {
  const { cardio: t, entries } = useLog()
  const { today, close, notify } = useApp()
  useClock()
  function finish() {
    if (!t) return
    const minutes = Math.round((t.length - activeTimer(t)) / 6) / 10
    if (minutes < 0.1) return notify('Log at least a few seconds first.')
    close()
    if (
      save({
        cardio: null,
        entries: [...entries, { id: id(), date: t.date, kind: 'cardio', label: t.name, minutes }],
      })
    )
      notify('Cardio logged')
  }
  return (
    <Sheet title="Easy cardio">
      {t ? (
        <>
          <span className="eyebrow">{t.name}</span>
          <div className="big-clock" id="cardio-clock">
            {clock(activeTimer(t))}
          </div>
          <p className="form-hint">Planned duration · {t.length / 60} min</p>
          <div className="quick-amounts">
            <Button
              action="cardio-pause"
              icon={t.end ? 'pause' : 'play'}
              onClick={() => save({ cardio: toggleTimer(t) })}
            >
              {t.end ? 'Pause' : 'Resume'}
            </Button>
            <Button action="cardio-save" className="btn primary" icon="check" onClick={finish}>
              Finish &amp; log
            </Button>
            <Button
              action="cardio-discard"
              className="text-btn"
              onClick={() => {
                save({ cardio: null })
                close()
              }}
            >
              Discard
            </Button>
          </div>
        </>
      ) : (
        <form
          id="cardio-form"
          onSubmit={(event) => {
            event.preventDefault()
            const data = new FormData(event.currentTarget),
              length = Number(data.get('minutes')) * 60
            save({
              cardio: {
                name: String(data.get('name')),
                length,
                left: length,
                end: Date.now() + length * 1000,
                date: today,
              },
            })
          }}
        >
          <label>
            Activity
            <Select name="name">
              <option>Incline walking</option>
              <option>Cycling</option>
              <option>Light jogging</option>
            </Select>
          </label>
          <Field
            label="Duration (minutes)"
            type="number"
            name="minutes"
            min={1}
            max={180}
            required
            defaultValue={25}
          />
          <FormFoot>Start cardio timer</FormFoot>
        </form>
      )}
    </Sheet>
  )
}

export function Nutrition() {
  const log = useLog()
  const { open, close, notify, date, setDate, today, entries: deleted, setEntries } = useApp()
  const list = log.entries.filter((e) => e.date === date)
  const removed = deleted.at(-1)
  function remove(entry: Entry) {
    const entries = log.entries.slice(),
      index = entries.indexOf(entry)
    entries.splice(index, 1)
    if (!save({ entries }, true)) return notify('Couldn’t remove entry. Check storage and try again.')
    setEntries([...deleted, { item: entry, index }])
    close()
  }
  function undo() {
    if (!removed) return
    const entries = log.entries.slice()
    entries.splice(removed.index, 0, removed.item)
    if (!save({ entries }, true)) return notify('Couldn’t restore entry. Check storage and try again.')
    setEntries(deleted.slice(0, -1))
    setDate(removed.item.date)
    notify('Entry restored')
  }
  return (
    <>
      <Head title="Nutrition & activity">
        <Button action="goals" icon="settings" onClick={() => open(<GoalsDialog />)}>
          Daily targets
        </Button>
      </Head>
      <Section title="Daily totals">
        <label className="date-control">
          <Icon name="calendar" size={16} />
          <input
            type="date"
            aria-label="Log date"
            id="view-date"
            value={date}
            max={today}
            onChange={(e) => {
              if (e.target.value && e.target.value <= today) setDate(e.target.value)
            }}
          />
        </label>
      </Section>
      <NutritionPanel />
      <Section title="Movement" />
      <div className="movement-grid">
        <MetricCard metric="steps" date={date} />
        <div className="card cardio-box">
          <div className="icon-box cyan">
            <Icon name="walk" size={24} />
          </div>
          <div>
            <h3>Easy cardio</h3>
            <p>
              {num(list.reduce((n, e) => n + (e.kind === 'cardio' ? e.minutes : 0), 0))} min logged ·
              25–30 min per session
            </p>
          </div>
          <Button action="cardio" icon="timer" onClick={() => open(<CardioDialog />)}>
            {log.cardio ? 'Resume timer' : 'Open timer'}
          </Button>
        </div>
      </div>
      {removed && (
        <div className="undo-line" role="status">
          Removed {removed.item.label}{' '}
          <Button action="undo-remove" className="text-btn" icon="repeat" onClick={undo}>
            Undo
          </Button>
        </div>
      )}
      <Section title="Daily entries">
        <Button
          action="log"
          className="btn light"
          icon="plus"
          data-kind="meal"
          onClick={() => open(<LogDialog />)}
        >
          Add entry
        </Button>
      </Section>
      <div className="card">
        {list.length ? (
          list.reverse().map((e) => (
            <div key={e.id} className="record">
              <span className={'icon-box ' + (e.kind === 'meal' ? 'pink' : 'cyan')}>
                <Icon name={e.kind === 'meal' ? 'nutrition' : 'walk'} />
              </span>
              <div className="grow">
                <strong>{e.label}</strong>
                <small>
                  {e.kind === 'meal'
                    ? mealText(e)
                    : e.kind === 'steps'
                      ? num(e.steps) + ' steps'
                      : num(e.minutes) + ' min'}
                </small>
              </div>
              <Small
                action="remove-entry"
                icon="trash"
                label="Delete entry"
                data-id={e.id}
                onClick={() =>
                  open(
                    <Confirm
                      title="Delete entry?"
                      action="confirm-remove"
                      label="Delete entry"
                      icon="trash"
                      onConfirm={() => remove(e)}
                    >
                      <p>
                        This removes <strong>{e.label}</strong> from the daily totals.
                      </p>
                    </Confirm>,
                  )
                }
              />
            </div>
          ))
        ) : (
          <Empty icon="nutrition" title="No entries for this day">
            Log a meal, add steps, or time a cardio session.
          </Empty>
        )}
      </div>
    </>
  )
}

import { Fragment, useState, useMemo } from 'react'
import { Icon } from './Icon'
import { Button, Empty, Head, Section, Select, Small, Tab, Track } from './ui'
import { LogDialog } from './Nutrition'
import { dateObj, fmtDate, latest, longDate, MEASURE, measures, monday, num, shift } from './model'
import { lifts, weekAverages, difference, strengthTrend } from './stats'
import { useApp, useLog } from './state'

type Point = { k: string; v: number }
function Chart({ points, unit, label }: { points: Point[]; unit: string; label: string }) {
  const [selected, select] = useState<number>()
  if (!points.length) return <p className="prior">No matching entries in this range.</p>
  const values = points.map((p) => p.v)
  const lo = Math.floor(Math.min(...values) - 0.5),
    hi = Math.ceil(Math.max(...values) + 0.5)
  const first = dateObj(points[0].k).getTime(),
    span = Math.max(1, dateObj(points[points.length - 1].k).getTime() - first)
  const y = (v: number) => 136 - ((v - lo) / (hi - lo)) * 116
  const dots = points.map((p) => ({
    x: points.length === 1 ? 206 : 50 + ((dateObj(p.k).getTime() - first) / span) * 315,
    y: y(p.v),
    text: longDate(p.k) + ' · ' + num(p.v) + ' ' + unit,
  }))
  const path = dots.map((d) => d.x + ',' + d.y).join(' ')
  const last = dots.length - 1,
    index = Math.min(selected ?? last, last),
    marker = dots[index]
  return (
    <div className="plot">
      <svg
        className="trend"
        viewBox="0 0 380 166"
        role="img"
        aria-label={label + ', ' + points.length + ' points'}
      >
        {[hi, (hi + lo) / 2, lo].map((v) => (
          <Fragment key={v}>
            <path d={'M50 ' + y(v) + 'H365'} stroke="var(--line)" strokeDasharray="3 4" />
            <text x="0" y={y(v) + 4}>
              {num(v)}
            </text>
          </Fragment>
        ))}
        <polygon
          points={dots[0].x + ',136 ' + path + ' ' + dots[last].x + ',136'}
          fill="var(--soft-accent)"
          opacity=".55"
        />
        <polyline
          points={path}
          fill="none"
          stroke="var(--accent)"
          strokeLinejoin="round"
          strokeWidth="2.5"
        />
        {dots.map((d, i) => (
          <circle key={points[i].k} cx={d.x} cy={d.y} r="3" fill="var(--accent)">
            <title>{d.text}</title>
          </circle>
        ))}
        <circle
          className="marker"
          cx={marker.x}
          cy={marker.y}
          r="5"
          fill="var(--accent)"
          stroke="var(--surface)"
          strokeWidth="2"
        />
        <text x="50" y="160">
          {fmtDate(points[0].k)}
        </text>
        {last > 0 && (
          <text x="365" y="160" textAnchor="end">
            {fmtDate(points[last].k)}
          </text>
        )}
      </svg>
      {last > 0 && (
        <input
          type="range"
          min="0"
          max={last}
          value={index}
          aria-label={'Explore ' + label}
          aria-valuetext={marker.text}
          onChange={(e) => select(Number(e.target.value))}
        />
      )}
      <output>{marker.text}</output>
    </div>
  )
}

function useInRange() {
  const { today, weeks } = useApp()
  const start = shift(monday(today), -7 * (weeks - 1))
  return (p: Point) => !weeks || p.k >= start
}
function Averages() {
  const { measure: key, setMeasure, today, weeks } = useApp()
  const log = useLog()
  const points = weekAverages(log.measures, key).filter(useInRange()),
    last = points.at(-1),
    v = latest(log, key, today)?.[key]
  const [name, unit] = MEASURE[key]
  const prior = latest(log, key, shift(today, -14)),
    old = prior?.[key]
  const change = old != null && v != null ? Math.round((v - old) * 10) / 10 : null
  return (
    <div className="card trend-card orange">
      <Section title="Weekly averages">
        <Icon name="chart" />
      </Section>
      <div className="tab-row small-tabs">
        {measures.map((k) => (
          <Tab
            action="measure-tab"
            data-key={k}
            key={k}
            selected={key === k}
            onClick={() => setMeasure(k)}
          >
            {MEASURE[k][0]}
          </Tab>
        ))}
      </div>
      <div className="metric-number">
        {last ? num(last.v) : '—'} <span>{unit}</span>
      </div>
      <p className="muted">
        {last
          ? `Week of ${fmtDate(last.k)} · ${last.n} ${last.n === 1 ? 'entry' : 'entries'}`
          : 'Weekly average'}
      </p>
      <Chart points={points} unit={unit} label={name + ' weekly average'} key={key + weeks} />
      <div className="note-line">
        {change == null || !prior
          ? 'Compare check-ins once they’re at least two weeks apart.'
          : `${change > 0 ? '+' : ''}${num(change)} ${unit} since your measurement on ${fmtDate(prior.date)}.`}
      </div>
    </div>
  )
}
type Sessions = { date: string; rows: ReturnType<typeof lifts> }[]
function Goal({ sessions, name }: { sessions: Sessions; name: string }) {
  const { today } = useApp()
  const log = useLog()
  const changes = [
    { label: 'Average weight', unit: 'kg', delta: difference(log.measures, today, (m) => m.weight) },
    { label: 'Average waist', unit: 'cm', delta: difference(log.measures, today, (m) => m.waist) },
    {
      label: name + ' · best load',
      unit: 'kg',
      delta: difference(
        sessions,
        today,
        (s) => Math.max(...s.rows.filter((r) => r.name === name).map((r) => r.kg)),
        (xs) => Math.max(...xs),
      ),
    },
  ]
  return (
    <div className="card goal-panel">
      <span className="icon-box lime">
        <Icon name="target" size={22} />
      </span>
      <h2>Recomp goal</h2>
      <p className="muted">Your 4–6 month plan</p>
      <dl>
        <div>
          <dt>Height</dt>
          <dd>183 cm</dd>
        </div>
        <div>
          <dt>Starting weight</dt>
          <dd>79.5 kg</dd>
        </div>
        <div>
          <dt>Target weight</dt>
          <dd>77 kg</dd>
        </div>
        <div>
          <dt>Starting body fat</dt>
          <dd>16%</dd>
        </div>
        <div>
          <dt>Target body fat</dt>
          <dd>12–13%</dd>
        </div>
      </dl>
      {changes.some((c) => c.delta !== null) && (
        <section className="trend-summary">
          <h3>Changes over 14 days</h3>
          <p className="muted">Last 14 days compared with the previous 14. Only logged values count.</p>
          <dl>
            {changes.map(
              ({ label, delta, unit }) =>
                delta !== null && (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>
                      {delta > 0 ? '+' : ''}
                      {num(delta)} {unit}
                    </dd>
                  </div>
                ),
            )}
          </dl>
        </section>
      )}
    </div>
  )
}
function Strength({ sessions, name, names }: { sessions: Sessions; name: string; names: string[] }) {
  const { today, weeks, setLift, estimated, setEstimated } = useApp()
  const inRange = useInRange()
  if (!sessions.length)
    return (
      <Empty icon="barbell" title="Your first strength trend">
        Finish a workout to track loads, estimated maxes and weekly sets.
      </Empty>
    )
  const trend = strengthTrend(sessions, name, estimated, today)
  const points = trend.points.filter(inRange),
    last = points.at(-1)
  const maxSets = Math.max(1, ...trend.groups.values())
  return (
    <div className="progress-grid">
      <section className="card trend-card">
        <label>
          Exercise
          <Select id="lift-name" value={name} onChange={(event) => setLift(event.target.value)}>
            {names.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </Select>
        </label>
        <div className="tab-row small-tabs">
          <Tab
            action="strength-stat"
            data-key="load"
            selected={!estimated}
            onClick={() => setEstimated(false)}
          >
            Best load
          </Tab>
          <Tab
            action="strength-stat"
            data-key="max"
            selected={estimated}
            onClick={() => setEstimated(true)}
          >
            Estimated 1RM
          </Tab>
        </div>
        <div className="metric-number">
          {last ? num(last.v) : '—'} <span>kg</span>
        </div>
        <p className="muted">
          {last && fmtDate(last.k) + ' · '}All-time best load · {num(trend.heaviest)} kg
        </p>
        <Chart
          points={points}
          unit="kg"
          label={estimated ? 'Estimated one-rep max' : 'Best load'}
          key={name + weeks + estimated}
        />
        <p className="note-line">
          {estimated
            ? 'Epley estimate for loaded sets of 2–10 reps. Singles use the actual load.'
            : 'Highest logged load per day for this exercise.'}
        </p>
      </section>
      <section className="card goal-panel">
        <span className="icon-box lime">
          <Icon name="barbell" size={23} />
        </span>
        <h2>Sets this week</h2>
        <p className="muted">By primary muscle group · since {fmtDate(trend.start)}</p>
        {trend.groups.size ? (
          [...trend.groups]
            .sort((a, b) => b[1] - a[1])
            .map(([group, n]) => (
              <div className="group-row lime" key={group}>
                <span>{group}</span>
                <Track percent={(100 * n) / maxSets} />
                <b>{n}</b>
              </div>
            ))
        ) : (
          <p className="prior">No completed workouts this week.</p>
        )}
      </section>
    </div>
  )
}
export function Progress() {
  const log = useLog()
  const { lift, open, weeks, setWeeks } = useApp()
  const sessions = useMemo(
    () => log.history.map((s) => ({ date: s.date, rows: lifts(s) })),
    [log.history],
  )
  const names = [...new Set(sessions.flatMap((s) => s.rows.map((r) => r.name)))]
  const name = names.includes(lift) ? lift : (names[0] ?? '')
  return (
    <>
      <Head title="Progress">
        <Button
          action="log"
          className="btn primary"
          icon="plus"
          data-kind="body"
          onClick={() => open(<LogDialog initial="body" />)}
        >
          Log measurement
        </Button>
      </Head>
      <div className="tab-row small-tabs" aria-label="Chart range">
        {[4, 12, 0].map((n) => (
          <Tab
            key={n}
            action="trend-range"
            selected={n === weeks}
            data-weeks={n}
            onClick={() => setWeeks(n)}
          >
            {n ? n + ' weeks' : 'All time'}
          </Tab>
        ))}
      </div>
      <div className="progress-grid">
        <Averages />
        <Goal name={name} sessions={sessions} />
      </div>
      <Section title="Strength" />
      <Strength sessions={sessions} name={name} names={names} />
      <Section title="Measurements" />
      <div className="card scroll-table">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Weight</th>
              <th>Waist</th>
              <th>Body fat</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {log.measures
              .slice()
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((m) => (
                <tr key={m.date}>
                  <td>{longDate(m.date)}</td>
                  {measures.map((k) => (
                    <td key={k}>{m[k] == null ? '—' : num(m[k]) + ' ' + MEASURE[k][1]}</td>
                  ))}
                  <td>
                    <Small
                      action="edit-measure"
                      icon="edit"
                      label={'Edit measurement for ' + m.date}
                      data-date={m.date}
                      onClick={() => open(<LogDialog initial="body" day={m.date} />)}
                    />
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

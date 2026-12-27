'use strict';

// All statistics are projections of the log, never a second set of records.
function remaining(value, goal, unit) {
  const delta = Math.round((goal - value) * 10) / 10;
  return delta === 0 ? 'Goal met' : num(Math.abs(delta)) + ' ' + unit + (delta > 0 ? ' left' : ' over');
}

function nutritionPanel(date) {
  const today = totals(date);
  const target = db.goals.calories;
  const percent = Math.min(100, 100 * today.calories / target);
  const days = Array.from({length:7}, (_, i) => shift(date, -i))
    .filter(k => entries(k).some(e => e.kind === 'meal')).map(totals);
  const average = key => num(days.reduce((sum,d) => sum + d[key], 0) / days.length);
  const macros = ['protein','carbs','fat'].map(k => {
    const m = METRICS[k];
    return `<button class="macro ${m.color}" data-action="log" data-kind="meal" data-field="${k}">
      <span class="metric-icon">${ic(m.icon)}</span>
      <span class="grow"><strong>${m.name}</strong> · ${num(today[k])} / ${num(db.goals[k])} g
        <span class="track"><i style="width:${Math.min(100,today[k]/db.goals[k]*100)}%"></i></span>
      </span><span>${remaining(today[k],db.goals[k],'g')}</span>
    </button>`;
  }).join('');
  return `<section class="card nutrition-panel">
    <div class="energy orange">
      <div class="dial" style="--pct:${percent}%"><div>${ic('flame',22)}
        <strong>${num(today.calories)}</strong><small>kcal eaten</small></div></div>
      <div><h2>${remaining(today.calories,target,'kcal')}</h2>
      <p class="muted">Goal · ${num(target)} kcal</p>
      ${btn('log','Log meal','btn primary','plus','data-kind="meal"')}</div>
    </div>
    <div class="macros">${macros}</div>
    <div class="week-note">${ic('calendar',17)}<span><b>7-day average</b> · ${days.length ?
      `${average('calories')} kcal · ${average('protein')} g protein · ${days.length} of 7 days logged` :
      'No meals logged in this period'}</span></div>
  </section>`;
}

function recentMeals() {
  const seen = new Set(), options = [];
  for (let i=db.entries.length-1; i>=0 && options.length<12; i--) {
    const e = db.entries[i];
    if (e.kind !== 'meal') continue;
    const key = JSON.stringify([e.label,e.calories,e.protein,e.carbs,e.fat]);
    if (seen.has(key)) continue;
    seen.add(key);
    options.push(`<option value="${i}">${esc(e.label)} · ${num(e.calories)} kcal · ${num(e.protein)} g protein</option>`);
  }
  return options.length ? `<label>Repeat a recent meal<span class="select-field">
    <select id="recent-meal"><option value="">Choose a meal…</option>${options.join('')}</select>${ic('down',15)}
    </span></label>` : '';
}

// Primary training focus per program slot. A paired round counts once for each arm exercise.
const muscleGroups = [
  ['Chest','Chest','Quads','Back','Shoulders','Triceps','Core'],
  ['Hamstrings','Back','Shoulders','Hamstrings','Biceps','Core'],
  ['Chest','Chest','Back','Quads','Shoulders','Biceps']
];
function lifts(session) {
  const results = [];
  session.exercises.forEach((exercise,j) => {
    const group = muscleGroups[session.p][j] || 'Other';
    for (const row of exercise.rows) {
      if (!row.done) continue;
      results.push({name:exercise.pair ? 'Hammer curl' : exercise.choice, group, kg:row.kg, reps:row.reps});
      if (exercise.pair) results.push({name:'Cable tricep pushdown', group:'Triceps', kg:row.kg2, reps:row.reps2});
    }
  });
  return results;
}

function workoutSummary(s) {
  const now = lifts(s);
  const volume = now.reduce((sum,r) => sum + r.kg*r.reps,0);
  const old = db.history.slice(0,db.history.indexOf(s)).flatMap(lifts);
  const records = [];
  for (const name of new Set(now.map(r => r.name))) {
    const prior = old.filter(r => r.name === name);
    if (!prior.length) continue;
    const best = now.filter(r => r.name === name).sort((a,b) => b.kg-a.kg || b.reps-a.reps)[0];
    const same = prior.filter(r => r.kg === best.kg);
    const record = prior.every(r => r.kg < best.kg) ? 'Load record' :
      same.length && same.every(r => r.reps < best.reps) ? 'Rep record at this load' : '';
    if (record) records.push(`<p class="prior">${ic('bolt')} <b>${record}</b><br>${esc(name)} · ${num(best.kg)} kg × ${best.reps}</p>`);
  }
  return `<div class="session-summary">
    <div><b>${clock(s.ms/1000)}</b>Duration</div><div><b>${completed(s)}</b>Sets</div>
    <div><b>${num(volume)} kg</b>Volume</div></div>
    <p class="muted">Volume uses the loads and reps entered for each movement.</p>${records.join('')}`;
}

let liftName = '', trendWeeks = 12, strengthStat = 'load';
function inRange(points) {
  const start = shift(monday(dayKey()), -7*(trendWeeks-1));
  return trendWeeks ? points.filter(p => p.k >= start) : points;
}

function strengthPanel() {
  if (!db.history.length) return empty('barbell','Your first strength trend','Finish a workout to track loads, estimated maxes and weekly sets.');
  const sessions = db.history.map(s => ({date:s.date, rows:lifts(s)}));
  const names = [...new Set(sessions.flatMap(s => s.rows.map(r => r.name)))];
  if (!names.includes(liftName)) liftName = names[0];
  const estimated = strengthStat === 'max';
  const byDay = new Map(), groups = new Map(), start = monday(dayKey());
  let heaviest = 0;
  for (const s of sessions) {
    for (const r of s.rows) {
      if (s.date >= start && s.date <= dayKey()) groups.set(r.group, (groups.get(r.group)||0)+1);
      if (r.name !== liftName) continue;
      heaviest = Math.max(heaviest,r.kg);
      if (estimated && (!r.kg || r.reps > 10)) continue;
      const value = estimated && r.reps > 1 ? r.kg*(1+r.reps/30) : r.kg;
      byDay.set(s.date, Math.max(value,byDay.get(s.date)||0));
    }
  }
  const points = inRange([...byDay].sort().map(([k,v])=>({k,v})));
  const maxSets = Math.max(1,...groups.values());
  return `<div class="progress-grid">
    <section class="card trend-card">
      <label>Exercise<span class="select-field"><select id="lift-name">
      ${names.map(n=>`<option ${n===liftName?'selected':''}>${esc(n)}</option>`).join('')}</select>${ic('down',15)}</span></label>
      <div class="tab-row small-tabs">${[['load','Best load'],['max','Estimated 1RM']].map(([key,label])=>
        btn('strength-stat',label,'tab '+(key===strengthStat?'on':''),'',`data-key="${key}" aria-pressed="${key===strengthStat}"`)).join('')}</div>
      <div class="metric-number">${points.length?num(points.at(-1).v):'—'} <span>kg</span></div>
      <p class="muted">${points.length?fmtDate(points.at(-1).k)+' · ':''}All-time best load · ${num(heaviest)} kg</p>
      ${chart(points,'kg',estimated?'Estimated one-rep max':'Best load')}
      <p class="note-line">${estimated?'Epley estimate for loaded sets of 2–10 reps. Singles use the actual load.':'Highest logged load per day for this exercise.'}</p>
    </section>
    <section class="card goal-panel"><span class="icon-box purple">${ic('barbell',23)}</span><h2>Sets this week</h2>
      <p class="muted">By primary muscle group · since ${fmtDate(start)}</p>
      ${[...groups].sort((a,b)=>b[1]-a[1]).map(([group,n])=>`<div class="group-row purple"><span>${group}</span>
        <span class="track"><i style="width:${100*n/maxSets}%"></i></span><b>${n}</b></div>`).join('') || '<p class="prior">No completed workouts this week.</p>'}
    </section></div>`;
}

function rangePicker() {
  return `<div class="tab-row small-tabs" aria-label="Chart range">${[[4,'4 weeks'],[12,'12 weeks'],[0,'All time']].map(([n,label])=>
    btn('trend-range',label,'tab '+(n===trendWeeks?'on':''),'',`aria-pressed="${trendWeeks===n}" data-weeks="${n}"`)).join('')}</div>`;
}

// Keep the line's time scale proportional. A slider makes every value
// accessible to keyboard and touch users even in very dense series.
function chart(points,unit,label) {
  if (!points.length) return '<p class="prior">No matching entries in this range.</p>';
  const values = points.map(p=>p.v);
  const lo = Math.floor(Math.min(...values)-0.5), hi = Math.ceil(Math.max(...values)+0.5);
  const first = dateObj(points[0].k), span = Math.max(1,dateObj(points.at(-1).k)-first);
  const y = v => 136-(v-lo)/(hi-lo)*116;
  const dots = points.map(p => ({
    x:points.length===1 ? 206 : 50+(dateObj(p.k)-first)/span*315,
    y:y(p.v), text:fmtDate(p.k,{day:'numeric',month:'short',year:'numeric'})+' · '+num(p.v)+' '+unit
  }));
  const path = dots.map(d=>d.x+','+d.y).join(' ');
  const last = dots.at(-1);
  return `<div class="plot">
    <svg class="trend" viewBox="0 0 380 166" role="img" aria-label="${esc(label)}, ${points.length} points">
    ${[hi,(hi+lo)/2,lo].map(v=>`<path d="M50 ${y(v)}H365" stroke="var(--line)" stroke-dasharray="3 4"/><text x="0" y="${y(v)+4}">${num(v)}</text>`).join('')}
    <polygon points="${dots[0].x},136 ${path} ${last.x},136" fill="var(--soft-accent)" opacity=".55"/>
    <polyline points="${path}" fill="none" stroke="var(--accent)" stroke-linejoin="round" stroke-width="2.5"/>
    ${dots.map(d=>`<circle cx="${d.x}" cy="${d.y}" r="3" fill="var(--accent)"><title>${d.text}</title></circle>`).join('')}
    <circle class="marker" cx="${last.x}" cy="${last.y}" r="5" fill="var(--accent)" stroke="var(--surface)" stroke-width="2"/>
    <text x="50" y="160">${fmtDate(points[0].k)}</text>${dots.length>1?`<text x="365" y="160" text-anchor="end">${fmtDate(points.at(-1).k)}</text>`:''}</svg>
    ${dots.length>1?`<input type="range" min="0" max="${dots.length-1}" value="${dots.length-1}" aria-label="Explore ${esc(label)}" aria-valuetext="${last.text}">`:''}
    <output>${last.text}</output>
  </div>`;
}

document.addEventListener('input',ev=>{
  if (!ev.target.matches('.plot input')) return;
  const plot=ev.target.closest('.plot'), dot=plot.querySelectorAll('circle')[ev.target.value];
  const marker=plot.querySelector('.marker');
  for(const key of ['cx','cy']) marker.setAttribute(key,dot.getAttribute(key));
  plot.querySelector('output').textContent=dot.textContent;
  ev.target.setAttribute('aria-valuetext',dot.textContent);
});

let calendarMonth = '', historyDate = '';
function monthOffset(n) {
  const date = dateObj(calendarMonth);
  date.setMonth(date.getMonth()+n);
  return dayKey(date);
}
function calendar() {
  if (!calendarMonth) calendarMonth = dayKey().slice(0,7)+'-01';
  const count = dateObj(shift(monthOffset(1),-1)).getDate();
  const offset = (dateObj(calendarMonth).getDay()+6)%7;
  const hits = new Set(db.history.map(s=>s.date));
  return `<section class="card month">
    <div class="week-top">${small('month','chevron','Previous month','data-step="-1"')}
      <h2>${fmtDate(calendarMonth,{month:'long',year:'numeric'})}</h2>
      ${small('month','chevron','Next month','data-step="1" '+(monthOffset(1)>dayKey()?'disabled':''))}</div>
    <div class="days">${DAYS.map(d=>`<span>${d.slice(0,2)}</span>`).join('')}
    ${Array.from({length:count},(_,i)=>{
      const date=shift(calendarMonth,i);
      const style=i===0?`style="grid-column:${offset+1}"`:'';
      return hits.has(date)?btn('history-date',i+1,'hit '+(historyDate===date?'picked':''),'',
        `${style} aria-label="Workouts on ${fmtDate(date)}" aria-pressed="${historyDate===date}" data-date="${date}"`):
        `<span ${style}>${i+1}</span>`;
    }).join('')}</div>
    <p class="muted">Select a training day to filter your log.</p>
  </section>`;
}

// Compare like periods, without treating missed check-ins as zeros.
function recompSummary() {
  const end = dayKey(), mid = shift(end,-13), start = shift(end,-27);
  const average = xs => xs.reduce((sum,n)=>sum+n,0)/xs.length;
  function difference(items, label, unit, value, aggregate) {
    const current = [], previous = [];
    for (const item of items) {
      if (item.date < start || item.date > end) continue;
      const n = value(item);
      if (Number.isFinite(n)) (item.date >= mid ? current : previous).push(n);
    }
    if (!current.length || !previous.length) return '';
    const delta = Math.round((aggregate(current)-aggregate(previous))*10)/10;
    return `<div><dt>${esc(label)}</dt><dd>${delta>0?'+':''}${num(delta)} ${unit}</dd></div>`;
  }
  const lines = difference(db.measures,'Average weight','kg',m=>m.weight,average)
    + difference(db.measures,'Average waist','cm',m=>m.waist,average)
    + difference(db.history, liftName+' · best load','kg', s=>
        Math.max(...lifts(s).filter(r=>r.name===liftName).map(r=>r.kg)),xs=>Math.max(...xs));
  if (!lines) return '';
  return `<section class="trend-summary"><h3>Changes over 14 days</h3>
    <p class="muted">Last 14 days compared with the previous 14. Only logged values count.</p>
    <dl>${lines}</dl></section>`;
}

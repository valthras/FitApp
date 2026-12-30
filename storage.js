'use strict';

// The installed app's log stays in localStorage. Snapshots have separate
// storage so even a full localStorage area can be backed up on this device.
function parseLog(raw) {
  const log = JSON.parse(raw);
  const object = x => x && typeof x === 'object' && !Array.isArray(x);
  const date = x => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x) && dayKey(dateObj(x)) === x;
  const list = (xs, check) => Array.isArray(xs) && xs.every(x => object(x) && check(x));
  const hasId = x => typeof x.id === 'string' && /^[a-zA-Z0-9_-]+$/.test(x.id);
  const timer = t => t === null || (object(t) && Number.isFinite(t.left) &&
    (t.end === null || Number.isFinite(t.end)));
  const entry = e => {
    if (!hasId(e) || !date(e.date) || typeof e.label !== 'string') return false;
    if (e.kind === 'meal') return ['calories','protein','carbs','fat'].every(k => Number.isFinite(e[k]));
    if (e.kind === 'steps') return Number.isFinite(e.steps);
    return e.kind === 'cardio' && Number.isFinite(e.minutes);
  };
  const pair = xs => Array.isArray(xs) && xs.length === 2 && xs.every(Number.isFinite);
  const session = s => object(s) && hasId(s) && date(s.date) && [0,1,2].includes(s.p) &&
    list(s.exercises, e => typeof e.choice === 'string' && pair(e.rest) &&
      pair(e.reps) && Number.isInteger(e.sets) &&
      list(e.rows, r => typeof r.done === 'boolean' && (!r.done ||
        (Number.isFinite(r.kg) && Number.isFinite(r.reps) &&
        (!e.pair || (Number.isFinite(r.kg2) && Number.isFinite(r.reps2))))))) &&
    s.exercises.length > 0;
  if (!object(log) || !date(log.start) || ![0,1,2].includes(log.next) ||
      ![2,3].includes(log.rounds) || ![0,1].includes(log.schedule) ||
      !object(log.variants) || !Object.values(log.variants).every(v=>typeof v==='string') ||
      !object(log.goals) ||
      !Object.keys(METRICS).every(k => Number.isFinite(log.goals[k]) && log.goals[k] > 0) ||
      !list(log.measures, m => date(m.date) && ['weight','waist','bf'].some(k => Number.isFinite(m[k]))) ||
      !list(log.entries, entry) ||
      !list(log.history, s => session(s) && Number.isFinite(s.ms)) ||
      !(log.active === null || (session(log.active) && Number.isInteger(log.active.index) &&
        log.active.exercises[log.active.index] && timer(log.active.timer))) ||
      !timer(log.cardio) || (log.cardio && (!date(log.cardio.date) ||
        typeof log.cardio.name !== 'string' || !Number.isFinite(log.cardio.length)))) throw new Error('Unrecognised Formwork log');
  return log;
}

function snapshotStore(mode, operation) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('formwork.backups', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('copies');
    open.onerror = () => reject(new Error('Cannot open backups'));
    open.onblocked = () => {
      open.onsuccess = () => open.result.close();
      reject(new Error('Close other copies of Formwork'));
    };
    open.onsuccess = () => {
      const connection = open.result;
      try {
        const tx = connection.transaction('copies', mode);
        const request = operation(tx.objectStore('copies'));
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error);
      } catch (error) { reject(error); }
      finally { connection.close(); }
    };
  });
}

// Keep one user-created copy and the pre-restore copy. Never rotate out
// unreadable originals. The recovery screen cannot edit the primary log.
function saveCopy(slot, raw) {
  return snapshotStore('readwrite', store => store.put({slot, raw, time: Date.now()}, slot));
}

function storageProblem(message) {
  const banner = $('#storage-status');
  banner.hidden = false;
  banner.innerHTML = message + ' ' + btn('retry-save','Retry','text-btn') + ' ' +
    btn('backups','Backups','text-btn');
  $('#notice').classList.remove('show');
}

function writeLog(log) {
  if (localStorage.getItem(KEY) !== savedRaw) return false;
  const raw = JSON.stringify(log);
  localStorage.setItem(KEY, raw);
  savedRaw = raw;
  dirty = false;
  $('#storage-status').hidden = true;
  return true;
}

function persist() {
  if (readError) return false;
  dirty = true;
  try {
    if (writeLog(db)) return true;
    storageProblem('The log changed elsewhere. Changes here are unsaved. Back them up before reloading.');
  } catch {
    storageProblem('Changes are only in memory. Retry or back up before leaving.');
  }
  return false;
}

// Commit the new history before updating the screen or the undo stack.
function saveHistory(history) {
  if (readError) return false;
  try {
    if (!writeLog({...db, history})) {
      notify('The log changed elsewhere. History was left unchanged.');
      return false;
    }
  } catch {
    notify('Couldn’t update history. Check storage and try again.');
    return false;
  }
  db.history = history;
  return true;
}

function loadLog() {
  try {
    savedRaw = localStorage.getItem(KEY);
    db = savedRaw === null ? defaults : parseLog(savedRaw);
    if (savedRaw === null) persist();
  } catch {
    readError = true;
    db = null;
  }
}

function recoveryView() {
  return `<main id="main"><section class="card trend-card">
    <h1>Log unavailable</h1>
    <p class="muted">Formwork couldn’t open your log. Nothing has been reset. Check device storage and try again. Keep this installation and its site data.</p>
    <div class="form-foot">${btn('retry-read','Try again','btn primary')}${btn('backups','Local backups','btn')}</div>
  </section></main>`;
}

function describeCopy(log) {
  const count = (items, one, many = one + 's') => items.length + ' ' + (items.length === 1 ? one : many);
  return [count(log.history, 'workout'), count(log.entries, 'entry', 'entries'), count(log.measures, 'check-in')]
    .join(' · ') + (log.active ? ' · Workout in progress' : '');
}

let backupChoices = [];
async function backups(message = '') {
  showDialog('Local backups', '<p id="backup-loading">Checking this device…</p>');
  const loading = $('#backup-loading');
  try {
    const copies = await snapshotStore('readonly', store => store.getAll());
    if (!loading.isConnected || !$('#modal').open) return;
    backupChoices = [];
    const rows = copies.map(copy => {
      let log;
      try { log = parseLog(copy.raw); }
      catch { return '<p class="note-line">An unreadable original is preserved on this device.</p>'; }
      const i = backupChoices.push(copy) - 1;
      const title = copy.slot === 'manual' ? 'Your backup' : 'Before restore';
      return `<div class="history-ex"><h3>${title} · ${new Date(copy.time).toLocaleString()}</h3>
        <p>${describeCopy(log)}</p>${btn('restore','Restore…','text-btn','',`data-copy="${i}"`)}</div>`;
    }).join('');
    loading.parentElement.innerHTML = `<p>Backups belong to this copy of Formwork. Removing the app or clearing site data can erase both your log and these backups.</p>
      ${message ? `<p role="status" class="prior">${message}</p>` : ''}
      ${rows || '<p class="note-line">No backups in this copy. If you reinstalled, check the original Home Screen app and the site in Safari. Each can have a separate log.</p>'}
      ${readError ? '' : `<div class="history-ex"><h3>Current log</h3><p>${describeCopy(db)}</p>
      ${btn('backup',copies.some(x => x.slot === 'manual') ? 'Replace backup…' : 'Create backup','btn primary')}</div>`}`;
  } catch {
    loading.textContent = 'Local backups are unavailable. Check storage permissions and free space.';
  }
}

async function makeBackup() {
  if (readError) return;
  const raw = JSON.stringify(db);
  try {
    parseLog(raw);
    await saveCopy('manual', raw);
    if ($('#modal').open) backups('Backup saved on this device.');
  } catch { notify('Couldn’t save a backup. Check storage and try again.'); }
}

async function restoreBackup(copy, button) {
  if (!copy || button.disabled) return;
  button.disabled = true;
  const original = savedRaw;
  // Keep the exact original bytes when possible. A pending edit needs its own snapshot.
  const current = dirty ? JSON.stringify(db) : original;
  try {
    const restored = parseLog(copy.raw);
    if (original === undefined || localStorage.getItem(KEY) !== original) throw new Error();
    // Commit the safety copy before replacing anything, even for malformed JSON.
    if (current != null) await saveCopy(readError ? 'original-' + id() : 'previous', current);
    if (!button.isConnected || !$('#modal').open || localStorage.getItem(KEY) !== original ||
        (savedRaw !== original || (dirty && JSON.stringify(db) !== current))) throw new Error();
    localStorage.setItem(KEY, copy.raw);
    savedRaw = copy.raw;
    db = restored;
    dirty = readError = false;
    $('#storage-status').hidden = true;
    deletedEntries = [];
    resetHistoryView();
    planDay = -1;
    closeDialog();
    render();
    notify('Backup restored');
  } catch {
    button.disabled = false;
    notify('Restore stopped. Check storage and close other Formwork tabs before retrying.');
  }
}

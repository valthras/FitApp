"""Run with npm test, Playwright and system Chromium.
Uses an ephemeral loopback origin and fresh browser profiles. No real log is read.
"""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
import os
from pathlib import Path
import shutil
import subprocess
from threading import Thread

from playwright.sync_api import sync_playwright, expect


ROOT = Path(__file__).resolve().parents[1]
KEY = 'formwork.log.v1'
DIST = ROOT / 'dist'
PREFIX = '/FitApp/'
BUILT = {f.relative_to(DIST).as_posix() for f in DIST.rglob('*') if f.is_file()}
LEGACY = {'index.html', 'sw.js', 'manifest.json', 'icon-180.png', 'icon-192.png',
         'icon-512.png', 'storage.js', 'insights.js', 'refresh.css'}
BASE = '4526a97b5709508a5fd6191f1a6341e68e6f37f8'
CURRENT = '42724b843e297f13cc00885b127f3b585835d2cd'
FILES = BUILT | LEGACY
requests = []


def release(commit):
    names = LEGACY if commit == CURRENT else LEGACY - {'storage.js','refresh.css','insights.js'}
    return {f: subprocess.check_output(['git', 'show', f'{commit}:{f}'], cwd=ROOT) for f in names}


class Host(BaseHTTPRequestHandler):
    legacy = {}
    next_release = False
    unavailable = False

    def do_GET(self):
        requests.append((self.command, self.path))
        if self.unavailable:
            self.close_connection = True
            return
        name = self.path.removeprefix(PREFIX) or 'index.html'
        if not self.path.startswith(PREFIX) or name not in (self.legacy or BUILT):
            self.send_error(404)
            return
        data = self.legacy[name] if self.legacy else (DIST / name).read_bytes()
        if self.next_release:
            if name == 'sw.js':
                data = data.replace(b'CACHE_NAME = cachePrefix + ', b'CACHE_NAME = cachePrefix + "next-" + ')
            if name == 'index.html':
                data = data.replace(b'<html lang="en">', b'<html lang="en" data-release="next">')
        self.send_response(200)
        self.send_header('Content-Type', mimetypes.guess_type(name)[0])
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *_):
        pass


def raw(page):
    return page.evaluate('key => localStorage.getItem(key)', KEY)


def copies(page):
    return page.evaluate("""() => new Promise((resolve, reject) => {
        const open = indexedDB.open('formwork.backups', 1);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
            const db = open.result;
            const request = db.transaction('copies').objectStore('copies').getAll();
            request.onsuccess = () => resolve(Object.fromEntries(request.result.map(c=>[c.slot,c.raw])));
            request.onerror = () => reject(request.error);
            db.close();
        };
    })""")


def action(page, name):
    page.locator(f'[data-action="{name}"]:visible').first.click()


def enter(page, name, value):
    page.locator(f'#modal [name="{name}"]').fill(str(value))


def submit(page):
    page.locator('#modal [type=submit]').click()


def add_steps(page):
    page.locator('main [data-action=log][data-kind=steps]').click()
    enter(page, 'steps', 743)
    submit(page)


def seed(page):
    action(page, 'quick')
    enter(page, 'label', 'Synthetic <meal> & oats')
    for key, value in dict(calories=450, protein=32, carbs=49, fat=14).items():
        enter(page, key, value)
    submit(page)
    add_steps(page)
    page.locator('main [data-action=log][data-kind=body]').click()
    enter(page, 'waist', 83)
    enter(page, 'weight', 78)
    submit(page)
    page.goto(url + '#nutrition')
    action(page, 'goals')
    enter(page, 'protein', 180)
    submit(page)
    action(page, 'cardio')
    submit(page)
    # Advance only the disposable cardio timer.
    page.evaluate('db.cardio.end -= 600000')
    action(page, 'cardio-save')
    page.goto(url + '#plan')
    page.locator('.exercise-detail').nth(2).locator('summary').click()
    page.locator('[data-choice="0-2"]').select_option(label='Leg press')
    action(page, 'start')
    page.locator('.sets input').first.fill('24')
    action(page, 'set')
    action(page, 'finish')
    action(page, 'save-session')
    page.wait_for_url('**/#history')
    page.goto(url + '#overview')
    action(page, 'start')
    page.locator('.sets input').first.fill('51.5')
    action(page, 'set')
    action(page, 'pause-session')
    page.locator('[data-row="1"][data-val="kg"]').fill('52.25')
    data = json.loads(raw(page))
    assert data['history'][0]['exercises'][2]['choice'] == 'Leg press'
    assert data['active']['p'] == 1 and data['active']['timer']['sessionPaused']
    assert data['goals']['protein'] == 180
    assert [entry['kind'] for entry in data['entries']] == ['meal', 'steps', 'cardio']
    return raw(page)


def upgrade(page, commit):
    Host.legacy = release(commit)
    page.goto(url)
    page.wait_for_function('navigator.serviceWorker.controller && offlineStatus === "Ready offline"')
    before = seed(page)
    if commit == CURRENT:
        action(page, 'guide')
        page.locator('#appearance').select_option('dark')
        action(page, 'backups')
        action(page, 'backup')
        expect(page.get_by_text('Backup saved on this device.')).to_be_visible()
        action(page, 'close')
    Host.legacy = {}
    assert page.evaluate("""async () => {
        const registration = await navigator.serviceWorker.ready;
        const changed = new Promise(resolve =>
            navigator.serviceWorker.addEventListener('controllerchange', () => resolve(true), {once:true}));
        await registration.update();
        return Promise.race([changed, new Promise(resolve => setTimeout(() => resolve(false), 12000))]);
    }""")
    page.wait_for_function('navigator.serviceWorker.controller?.state === "activated"')
    page.reload()
    expect(page.locator('#root .exercise-path')).to_be_visible()
    assert raw(page) == before
    assert page.locator('[data-row="1"][data-val="kg"]').input_value() == '52.25'
    expect(page.locator('.timer-panel.counting')).to_be_in_viewport()
    action(page,'guide')
    expect(page.locator('#guide-offline-status')).to_have_text('Ready offline')
    if commit == CURRENT:
        expect(page.locator('#appearance')).to_have_value('dark')
        action(page, 'backups')
        expect(page.locator('#modal')).to_contain_text('1 workout')
        assert copies(page)['manual'] == before
    action(page, 'close')
    page.context.set_offline(True)
    page.wait_for_function('!navigator.onLine')
    response = page.reload()
    assert response.from_service_worker, 'Offline navigation bypassed the installed worker'
    page.wait_for_function('!navigator.onLine')
    assert raw(page) == before
    expect(page.locator('.timer-panel.counting')).to_be_in_viewport()
    print('PASS same-origin worker update, unchanged legacy log, offline reload and resume')
    return before


def on_device(page, before):
    action(page, 'guide')
    page.locator('#appearance').select_option('dark')
    action(page, 'backups')
    action(page, 'backup')
    expect(page.get_by_text('Backup saved on this device.')).to_be_visible()
    action(page, 'close')
    page.goto(url + '#nutrition')
    expect(page.locator('.week-note')).to_contain_text('450 kcal')
    action(page, 'log')
    page.locator('#recent-meal').select_option(index=1)
    submit(page)
    expect(page.locator('.week-note')).to_contain_text('900 kcal')
    after = raw(page)
    action(page, 'remove-entry')
    action(page, 'confirm-remove')
    assert raw(page) == before
    action(page, 'undo-remove')
    assert raw(page) == after
    page.reload()
    assert raw(page) == after
    expect(page.locator('html')).to_have_attribute('data-theme','dark')
    action(page, 'guide')
    action(page, 'backups')
    action(page, 'restore')
    action(page, 'confirm-restore')
    expect(page.locator('#modal')).not_to_be_visible()
    assert raw(page) == before
    assert copies(page)['previous'] == after
    page.goto(url+'#progress')
    action(page, 'edit-measure')
    enter(page, 'weight', '')
    enter(page, 'waist', 81)
    submit(page)
    measure = json.loads(raw(page))['measures'][0]
    assert measure['weight'] == 78 and measure['waist'] == 81
    print('PASS offline meal repeat, delete and undo, partial check-in, backup and restore, theme')
    page.goto(url+'#overview')
    saved = raw(page)
    page.evaluate("""() => {
        window.originalSave=Storage.prototype.setItem;
        Storage.prototype.setItem=()=>{throw new DOMException('test','QuotaExceededError')};
    }""")
    add_steps(page)
    assert raw(page) == saved
    expect(page.locator('#storage-status')).to_be_visible()
    assert not page.locator('#notice.show').count()
    page.evaluate('() => {Storage.prototype.setItem=window.originalSave}')
    action(page, 'retry-save')
    expect(page.locator('#storage-status')).not_to_be_visible()
    assert len(json.loads(raw(page))['entries']) == 4
    for invalid in ['{}', 'null', '{broken']:
        page.evaluate('([k,value])=>localStorage.setItem(k,value)',[KEY,invalid])
        page.reload()
        expect(page.get_by_text('Log unavailable')).to_be_visible()
        assert raw(page) == invalid
    action(page, 'backups')
    action(page, 'restore')
    action(page, 'confirm-restore')
    expect(page.locator('#modal')).not_to_be_visible()
    assert raw(page) == before
    assert '{broken' in copies(page).values()
    print('PASS failed write and retry, unreadable log protection and confirmed recovery')


def delete_with_active_session(page):
    # This log has one completed session and a paused workout with unfinished inputs.
    original = raw(page)
    page.goto(url+'#history')
    action(page, 'history-date')
    action(page, 'history-detail')
    action(page, 'delete-workout')
    expect(page.locator('#modal')).to_contain_text('Full Body A')
    page.get_by_role('button', name='Cancel').click()
    expect(page.locator('.session-summary')).to_be_visible()
    assert raw(page) == original
    action(page, 'delete-workout')
    page.evaluate("""() => {
        window.originalSave=Storage.prototype.setItem;
        Storage.prototype.setItem=()=>{throw new DOMException('test','QuotaExceededError')};
    }""")
    action(page, 'confirm-delete-workout')
    expect(page.locator('.dialog-status')).to_contain_text('Couldn’t update history')
    assert raw(page) == original and page.locator('.history-row').count() == 1
    page.evaluate('() => {Storage.prototype.setItem=window.originalSave}')
    action(page, 'confirm-delete-workout')
    expect(page.locator('.history-row')).to_have_count(0)
    expect(page.locator('.days .hit')).to_have_count(0)
    expect(page.get_by_text('All workouts')).to_be_visible()
    assert json.loads(raw(page)) == {**json.loads(original), 'history': []}
    page.goto(url+'#progress')
    expect(page.get_by_text('Your first strength trend')).to_be_visible()
    page.goto(url+'#history')
    action(page, 'undo-workout')
    assert raw(page) == original
    expect(page.locator('.days .hit')).to_have_count(1)
    print('PASS cancel, failed deletion, filtered empty day and undo with active session')


def delete_by_id(page):
    page.set_viewport_size(dict(width=390,height=844))
    page.goto(url+'#history')
    original = raw(page)
    expected = json.loads(original)
    # Delete one of two Full Body A sessions on the same day, then a different workout.
    newest = expected['history'].pop()
    other = expected['history'][-1]
    page.locator(f'.days .hit[data-date="{newest["date"]}"]').click()
    for session in [newest, other]:
        page.locator(f'.history-row[data-id="{session["id"]}"]').click()
        action(page, 'delete-workout')
        action(page, 'confirm-delete-workout')
    expect(page.locator('.days .picked')).to_have_count(1)
    action(page, 'undo-workout')
    assert json.loads(raw(page)) == expected
    action(page, 'undo-workout')
    assert raw(page) == original
    action(page, 'history-detail')
    action(page, 'delete-workout')
    action(page, 'confirm-delete-workout')
    assert page.reload().from_service_worker
    assert json.loads(raw(page)) == expected
    expect(page.locator('[data-action=undo-workout]')).to_have_count(0)
    page.goto(url+'#progress')
    expect(page.locator('.trend-card').last).to_contain_text('All-time best load · 24 kg')
    print('PASS individual same-day deletion, ordered undo, offline persistence and updated best load')


def training(page):
    page.goto(url+'#session')
    action(page, 'pause-session')
    action(page, 'add-time')
    action(page, 'pause-rest')
    action(page, 'skip-rest')
    action(page, 'finish')
    action(page, 'save-session')
    expect(page.locator('.session-summary')).to_contain_text('309 kg')
    action(page, 'close')
    action(page, 'history-date')
    assert page.locator('.history-row').count() == 2
    action(page, 'month')
    page.goto(url+'#overview')
    action(page, 'start')
    page.locator('#session-exercise').select_option('5')
    page.locator('[data-val=kg]').first.fill('12')
    page.locator('[data-val=kg2]').first.fill('31')
    action(page,'set')
    action(page,'finish')
    action(page,'save-session')
    expect(page.locator('.session-summary')).to_contain_text('430 kg')
    action(page, 'close')
    page.goto(url+'#overview')
    action(page,'start')
    expect(page.locator('.prior-row')).to_contain_text('24 kg')
    page.locator('.sets input').first.fill('26')
    action(page,'set')
    action(page,'finish')
    action(page,'save-session')
    expect(page.locator('#modal')).to_contain_text('Load record')
    action(page, 'close')
    page.goto(url+'#progress')
    page.locator('[data-key=max]').click()
    expect(page.locator('.trend-card').last).to_contain_text('31.2 kg')
    page.locator('#lift-name').select_option(label='Cable tricep pushdown')
    expect(page.locator('.trend-card').last).to_contain_text('41.3 kg')
    expect(page.locator('.group-row').filter(has_text='Biceps')).to_contain_text('1')
    expect(page.locator('.group-row').filter(has_text='Triceps')).to_contain_text('1')
    print('PASS timer, calendar, prior sets, volume, records, supersets and strength estimates')


def trends_and_layout(page):
    # Extend the synthetic fixture through the public log format. The app exposes no test globals.
    page.evaluate("""key => {
        const db=JSON.parse(localStorage.getItem(key));
        for(const [days,weight] of [[7,77],[21,79],[120,81]]){
            const d = new Date(db.start+'T12:00:00Z');
            d.setUTCDate(d.getUTCDate()-days);
            const date=d.toISOString().slice(0,10);
            db.measures.push({date,weight});
            const session=structuredClone(db.history.find(s=>s.p===0));
            Object.assign(session,{id:'fixture-'+days,date,ms:3000000,running:null});
            Object.assign(session.exercises[0].rows[0],{done:true,kg:22,reps:9});
            db.history.unshift(session);
        }
        localStorage.setItem(key,JSON.stringify(db));
    }""", KEY)
    page.reload()
    page.locator('#lift-name').select_option(label='Low-incline dumbbell press')
    expect(page.locator('.trend-summary')).to_contain_text('+4 kg')
    page.locator('[data-weeks="4"]').click()
    slider = page.locator('.plot input').first
    expect(slider).to_have_attribute('max','2')
    slider.press('Home')
    expect(page.locator('.plot output').first).to_contain_text('79 kg')
    page.locator('[data-weeks="0"]').click()
    expect(slider).to_have_attribute('max','3')
    for width in [320,390,636,768,1440]:
        page.set_viewport_size(dict(width=width,height=844))
        for view in ['overview','nutrition','progress','plan','history']:
            page.goto(url+'#'+view)
            page.wait_for_function('v=>document.body.dataset.view===v',arg=view)
            if view == 'nutrition':
                for selector in ('.dial', '.dial > div'):
                    ring = page.locator(selector).bounding_box()
                    assert ring['width'] == ring['height'], (width, selector, ring)
            assert page.evaluate("""() => [...document.querySelectorAll('html,main,.metric,.page-head,.card')]
              .every(el=>el.scrollWidth <= el.clientWidth+3)"""), (width,view)
    print('PASS range selection, chart values, 14-day comparisons and page widths')


def denied_storage(browser):
    context = browser.new_context()
    page = context.new_page()
    page.goto(url)
    saved = raw(page)
    page.add_init_script("""Storage.prototype.getItem = () => {
        throw new DOMException('test', 'SecurityError');
    };""")
    page.reload()
    expect(page.get_by_text('Log unavailable')).to_be_visible()
    other = context.new_page()
    other.goto(url)
    assert raw(other)==saved
    context.close()
    print('PASS denied reads leave original storage intact')


def home_screen_update(browser):
    context = browser.new_context(viewport={'width':320,'height':810}, reduced_motion='reduce')
    context.set_default_timeout(8000)
    page = context.new_page()
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.add_init_script('Object.defineProperty(navigator, "standalone", {value:true})')
    page.goto(url)
    page.wait_for_function('!!navigator.serviceWorker.controller')
    expect(page.locator('.install-tip')).to_contain_text('erase your log')
    page.locator('.install-tip [data-action=guide]').click()
    action(page,'check-updates')
    expect(page.locator('#update-status')).to_have_text('Formwork is up to date.')
    action(page,'close')
    action(page,'dismiss-tip')
    add_steps(page)
    action(page,'guide')
    action(page,'backups')
    action(page,'backup')
    expect(page.get_by_text('Backup saved on this device.')).to_be_visible()
    action(page,'close')
    saved = raw(page)

    # Separate storage at the same address simulates another installation.
    other = browser.new_context()
    fresh = other.new_page()
    fresh.goto(url+'#history')
    action(fresh,'backups')
    expect(fresh.locator('#modal')).to_contain_text('No backups in this copy.')
    expect(fresh.locator('[data-action=restore]')).to_have_count(0)
    assert not json.loads(raw(fresh))['entries']
    other.close()

    # Leave an edit in memory while the worker updates in the background.
    page.evaluate("""() => {
        window.originalSave=Storage.prototype.setItem;
        Storage.prototype.setItem=()=>{throw new DOMException('test','QuotaExceededError')};
    }""")
    add_steps(page)
    Host.next_release = True
    action(page,'guide')
    action(page,'check-updates')
    action(page,'apply-update')
    expect(page.locator('#update-status')).to_contain_text('Reload paused')
    assert raw(page) == saved
    expect(page.locator('.metric.cyan .metric-number')).to_contain_text('1,486')
    action(page,'close')
    expect(page.locator('.update-banner')).to_have_count(0)
    page.evaluate('() => {Storage.prototype.setItem=window.originalSave}')
    action(page,'retry-save')
    before = raw(page)
    assert len(json.loads(before)['entries']) == 2
    expect(page.locator('.update-banner')).to_be_in_viewport()
    action(page,'dismiss-update')
    expect(page.locator('.update-banner')).to_have_count(0)
    context.set_offline(True)
    action(page,'guide')
    action(page,'apply-update')
    expect(page.locator('html')).to_have_attribute('data-release','next')
    expect(page.locator('.install-tip')).to_have_count(0)
    assert raw(page) == before
    assert copies(page)['manual'] == saved
    action(page,'guide')
    action(page,'check-updates')
    expect(page.locator('#update-status')).to_contain_text('Connect to the internet')
    action(page,'close')
    # If only the primary log disappears, a surviving snapshot is still recoverable.
    page.evaluate('key => localStorage.removeItem(key)', KEY)
    page.reload()
    page.goto(url+'#history')
    action(page,'backups')
    expect(page.locator('#modal')).to_contain_text('1 entry')
    action(page,'restore')
    action(page,'confirm-restore')
    expect(page.locator('#modal')).not_to_be_visible()
    assert raw(page) == saved
    context.close()
    Host.next_release = False
    print('PASS separate installation, update check, unsaved edit protection and recovery from empty History')


def automatic_update(browser):
    with browser.new_context(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True,
                             color_scheme='dark', reduced_motion='reduce') as context:
        page = context.new_page()
        page.set_default_timeout(12000)
        page.on('pageerror',lambda error: errors.append(str(error)))
        page.goto(url)
        page.wait_for_function('!!navigator.serviceWorker.controller')
        banner = page.locator('.update-banner')
        action(page,'start')
        page.locator('.sets input').first.fill('31.5')
        action(page,'set')
        action(page,'pause-session')
        before = raw(page)
        assert json.loads(before)['active']['timer']['sessionPaused']
        expect(banner).to_have_count(0)

        # A release arrives while the app is suspended. Returning should offer it
        # without touching the workout or navigating until the user taps Update now.
        Host.next_release = True
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        expect(banner).to_be_in_viewport(timeout=12000)
        assert page.locator('html').get_attribute('data-release') is None
        assert raw(page) == before
        # Drop connections at the origin so both engines must navigate from the
        # installed cache, without a browser-level network override.
        Host.unavailable = True
        try:
            with page.expect_navigation(wait_until='domcontentloaded'):
                banner.get_by_role('button',name='Update now').tap()
            expect(page.locator('html')).to_have_attribute('data-release','next')
            expect(page.locator('.sets input').first).to_have_value('31.5')
            expect(page.locator('.timer-panel.counting')).to_be_in_viewport()
            assert raw(page) == before
            expect(banner).to_have_count(0)
        finally:
            Host.unavailable = False
    Host.next_release = False
    print('PASS automatic update on resume, one-tap offline reload and unchanged workout in',
          browser.browser_type.name)


def mobile(browser):
    with browser.new_context(viewport={'width':393,'height':852}, is_mobile=True, has_touch=True,
                             color_scheme='dark', reduced_motion='reduce') as context:
        page = context.new_page()
        page.set_default_timeout(10000)
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(url)
        expect(page.locator('html')).to_have_attribute('data-theme','dark')
        action(page,'quick')
        enter(page,'label','Synthetic breakfast')
        enter(page,'calories',400)
        submit(page)
        page.locator('a[href="#nutrition"]').tap()
        expect(page.locator('.dial strong')).to_have_text('400')
        ring = page.locator('.dial').bounding_box()
        assert ring['width'] == ring['height']
        page.locator('a[href="#plan"]').tap()
        page.locator('#optional-core').check()
        action(page,'start')
        expect(page.locator('.exercise-path button')).to_have_count(7)
        page.locator('.sets input').first.fill('23.5')
        page.locator('[data-action="rep-step"][data-delta="1"]').first.tap()
        action(page,'set')
        action(page,'pause-session')
        before = raw(page)
        assert json.loads(before)['active']['timer']['sessionPaused']
        page.reload()
        expect(page.locator('.sets input').first).to_have_value('23.5')
        assert raw(page) == before
        action(page,'finish')
        action(page,'save-session')
        expect(page.locator('.session-summary')).to_contain_text('164.5 kg')
        action(page,'close')
        expect(page.locator('.history-row')).to_have_count(1)
        page.locator('a[href="#progress"]').tap()
        expect(page.locator('#lift-name')).to_have_value('Low-incline dumbbell press')
        action(page,'guide')
        page.locator('#appearance').select_option('light')
        action(page,'backups')
        action(page,'backup')
        expect(page.get_by_text('Backup saved on this device.')).to_be_visible()
        assert copies(page)['manual'] == raw(page)
        expect(page.locator('html')).to_have_attribute('data-theme','light')
    print('PASS mobile navigation, nutrition, workout resume, history, progress and backup in',
          browser.browser_type.name)


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1',0), Host) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        url = f'http://127.0.0.1:{server.server_port}{PREFIX}'
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
        context = browser.new_context(reduced_motion='reduce',viewport={'width':390,'height':844})
        context.set_default_timeout(5000)
        errors, traffic = [], []
        context.on('request',lambda r: traffic.append((r.method,r.url,r.post_data)))
        page = context.new_page()
        page.on('pageerror',lambda error: errors.append(str(error)))
        with browser.new_context(reduced_motion='reduce') as latest:
            latest_page = latest.new_page()
            latest_page.on('pageerror',lambda error: errors.append(str(error)))
            upgrade(latest_page, CURRENT)
        before = upgrade(page, BASE)
        on_device(page,before)
        delete_with_active_session(page)
        training(page)
        trends_and_layout(page)
        delete_by_id(page)
        denied_storage(browser)
        home_screen_update(browser)
        automatic_update(browser)
        mobile(browser)
        if os.getenv('TEST_WEBKIT'):
            with pw.webkit.launch() as webkit:
                automatic_update(webkit)
                mobile(webkit)
        assert not errors, errors
        assert all(m=='GET' and path.startswith(PREFIX) and path.removeprefix(PREFIX) in FILES|{''} for m,path in requests)
        assert all(m=='GET' and u in {url+f for f in FILES|{''}} and not body
                   for m,u,body in traffic)
        print('PASS only static file requests, no page errors')
        browser.close()
        server.shutdown()

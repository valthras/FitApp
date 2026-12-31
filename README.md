# FitApp

FitApp appears on the Home Screen as **Formwork**. Use it to log strength workouts, meals, steps, cardio and body measurements, resume unfinished sessions and review progress.

**Keep the original Home Screen app.** Formwork stores your log and backups in that installation. Removing the app or clearing site data can erase both. GitHub hosts the app files and receives no copy of your log.

## Updating on iPhone

Keep using the **existing icon**. When GitHub Pages publishes a new build, Formwork checks for it on launch, when you return to the app or reconnect, and every five minutes while the app is visible. Once the files are saved, tap **Update now** to reload in place. Your saved log and unfinished workout stay on the device. Use any Undo you need first.

You can dismiss the banner and update later from the book icon at the top right under **Program guide**. This is also where you can **Check for updates** manually. On an older version, tap **Reload to update** once to get the banner for future releases. The Home Screen icon itself may stay the same.

If your version predates the update button, open the existing app online, let it load, then close and reopen it from the same icon.

## If your log looks empty

1. Look for the original Formwork installation. Check **History** there and open the original site in Safari. On iPhone, the browser and each Home Screen installation can have separate storage.
2. In each copy, open **Program guide → Local backups**. Empty History also has a **Check backups** button. Keep any existing backups intact. Check the date and counts before choosing a restore.
3. If a copy still has the log, keep using that copy. Restoring a backup replaces the log in the copy where you restore it. If the original storage was erased and no copy remains, Formwork cannot recover those records.

## Development

Formwork is a React and TypeScript progressive web app. Vite compiles the screens, styles and artwork into static files. No server, sign-in or cloud data store is required.

Use Node.js 24 and run `npm ci`, then `npm run dev`. The development server skips service worker registration. Use a separate port for the production preview so an installed worker cannot cache the development app.

- `npm run typecheck` checks the TypeScript sources in strict mode.
- `npm run build` type-checks and produces `dist/`, including a service worker with a cache version derived from the exact release files.
- `npm run preview` serves the production build locally. Open it online once and check for **Ready offline** in Program guide before testing offline use.
- `npm test` rebuilds and runs the browser tests described below.

## GitHub Pages

[Formwork](https://valthras.github.io/FitApp/) uses relative asset URLs, hash navigation, and the same manifest ID, launch URL and worker scope at `/FitApp/`. Choose **Settings → Pages → Build and deployment → Source → GitHub Actions** for this repository. [The Pages workflow](.github/workflows/pages.yml) builds and tests pull requests. After a successful build on `main` it publishes only `dist/`. The workflow can also be run manually from Actions on `main`.

## How the app works

- [main.tsx](src/main.tsx) starts React and [state.tsx](src/state.tsx) coordinates navigation, timers, dialogs and view state.
- [model.ts](src/model.ts) defines the saved data and session helpers. [plan.ts](src/plan.ts) contains the original exercise order and goals.
- [storage.ts](src/storage.ts) validates the log, writes edits, manages local backups and protects unreadable originals. React subscribes to its snapshots.
- [stats.ts](src/stats.ts) calculates workout records and progress from the log.
- [public/manifest.json](public/manifest.json) defines the Home Screen identity. [offline.ts](src/offline.ts) coordinates in-place updates with [the worker](scripts/sw.js). The offline cache contains only static app files.

## Data storage

The log lives under **`formwork.log.v1`** in `localStorage`. Formwork reads the JSON as a `Log` and writes the whole object back on each save. Appearance uses `formwork.theme` and the Home Screen tip uses `formwork.installTipDismissed`.

| Field in `Log` | What it stores |
| --- | --- |
| `history` | Completed workouts with dates, durations, exercise choices, sets, loads and reps |
| `active` | Unfinished workout, current exercise, set inputs and timers |
| `entries` | Dated meals with calories and macros, step counts and logged cardio sessions |
| `measures` | Weight, waist and body fat, grouped by date |
| `goals` | Daily calorie, protein, carbohydrate, fat and step targets |
| `schedule` | Selected training days |
| `next` | Index of the next workout in the A/B/C rotation |
| `variants` | Exercise choices keyed by workout and exercise position |
| `rounds` | Number of superset rounds |
| `core` | Whether optional core work is enabled |
| `cardio` | Current cardio activity and timer state |
| `start` | Date the local log was initialized |

Saving a workout moves it from `active` to `history` and advances `next`. A measurement updates only the fields you fill in for that date. After deleting a nutrition or activity entry, use **Undo** in Nutrition before reloading.

## Local backups and recovery

Open **Program guide → Local backups → Create backup** to save a snapshot in this installation’s IndexedDB. Replacing a manual backup requires confirmation. Restoring a snapshot replaces the whole log, including unfinished sessions. Formwork first saves a safety copy in the **Before restore** slot. Each restore updates that slot. Unreadable originals are retained separately in the same database.

If your log cannot be opened, Formwork blocks editing and leaves the original in place. Check storage permissions, then retry or choose a saved backup. If saving fails, keep the app open. Use **Retry** after freeing space or save a local backup before leaving. Avoid editing in multiple tabs. A stale copy cannot automatically merge with a newer log.

## Using the new views

- During a workout, tap a progress segment or swipe across the exercise instructions to switch exercises. The active timer stays visible. On small screens tap the Formwork logo to return to Today.
- In Nutrition, choose a recent meal in Quick log to prefill the editable form. The seven-day average includes days with meal entries through the selected date.
- In Progress, choose a date range and move the slider to inspect each point. Strength uses the best daily load or an estimated one-rep max from loaded sets of up to ten reps. Exercise variants are tracked separately. Weekly sets count one primary group per movement, including both halves of a superset.
- In History, select a training day or open a session to see logged sets, volume and records. Volume sums load times reps as entered, without doubling unilateral sets or guessing body weight.
- To remove a completed session, open **History → workout → Delete workout** and confirm. Use **Undo** in History before reloading to put it back. Removing a session updates the calendar and progress totals. It leaves the active session, next workout and existing backups unchanged.
- In Program guide, choose System, Light or Dark under Appearance.

## Privacy and updates

- Keep user data on the device. Never include it in network requests, URLs, analytics, crash reports or cloud services.
- Use synthetic examples in code, tests, screenshots and issues. The built-in training plan and default values in the source are public.
- Keep the installed app’s origin (protocol, host and port), storage key and data format compatible with existing logs. A different origin has separate local storage.
- Preserve the link between saved records and the training plan. For example, history uses a workout’s position in `PROGRAM` to display its label. Swapping A and B in that array can relabel old workouts even if the stored JSON stays identical.

## How to verify an update

Use a separate test installation with synthetic data. Never test against a real log.

Install Python Playwright with `python3 -m pip install playwright` and install Chromium with `python3 -m playwright install chromium` if no system Chromium is available. Run `npm test` with Git history containing `4526a97` and `42724b8`. To include the mobile WebKit checks locally, install WebKit with `python3 -m playwright install webkit` and use `TEST_WEBKIT=1 npm test`. The suite serves each version at `/FitApp/` on a temporary loopback origin, seeds a synthetic log and upgrades the worker in place to the production build. It also checks offline writes, recovery, analytics and responsive layouts. For manual checks on a Home Screen install, follow these steps.

1. On the current version, save a workout, a meal, steps, cardio and a measurement. Change a target and an exercise choice, then leave another workout unfinished.
2. Load the proposed version in the same test installation at the same origin. Keep its storage intact and confirm the new version is running.
3. Check workout labels, sets, daily totals, measurements and settings. Resume the unfinished workout and verify its inputs. Save a new entry, reload and confirm both old and new records remain.
4. Confirm that no test values appear in network requests. For offline changes, wait for **Ready offline**, disconnect and reload. Confirm the app opens and the log is still available.

## Contributing

Start each task on a separate branch from the latest `main`. Open a pull request using the [review template](.github/pull_request_template.md). Describe what changed, which checks passed and what remains unverified. Leave the pull request open for owner review. Merge only when the owner explicitly requests it. See [AGENTS.md](AGENTS.md) for the full workflow.

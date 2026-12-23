# FitApp

FitApp appears on the Home Screen as **Formwork**. Use it to log strength workouts, meals, steps, cardio and body measurements, resume unfinished sessions and review progress.

**Your logs stay on the device.** The app has no account system, cloud sync or automatic backup. Clearing the app’s local data can erase the only copy of your history.

## How the app works

FitApp is a static progressive web app with no build step. Open the HTTPS site while online and check for **Ready offline** in the Program guide before relying on it offline.

- [index.html](index.html) contains the HTML, CSS and JavaScript for the screens, training plan, timers and storage logic.
- [manifest.json](manifest.json) defines the Home Screen name, icons, app identity and launch URL.
- [sw.js](sw.js) caches the app files for offline use. This cache cannot restore a lost log.

## Data storage

At startup, the app reads one `localStorage` key, **`formwork.log.v1`**, and parses the JSON into an object called `db`. Each call to `persist()` saves the entire object back to that key.

| Field in `db` | What it stores |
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

Saving a workout moves it from `active` to `history` and advances `next`. Saving a body measurement replaces that date’s record, so a field left blank can remove a previous value for that day.

## Privacy and updates

- Keep user data on the device. Never include it in network requests, URLs, analytics, crash reports or cloud services.
- Use synthetic examples in code, tests, screenshots and issues. The built-in training plan and default values in the source are public.
- Keep the installed app’s origin (protocol, host and port), storage key and data format compatible with existing logs. A different origin has separate local storage.
- Preserve the link between saved records and the training plan. For example, history uses a workout’s position in `PROGRAM` to display its label. Swapping A and B in that array can relabel old workouts even if the stored JSON stays identical.

## Known limitations

- If reading or parsing the saved log fails at startup, the app tries to save defaults. A successful write can overwrite the existing log.
- If a write fails, a storage warning can appear alongside a success message. The latest changes may exist only in memory.

## How to verify an update

Use a separate test installation with synthetic data. Never test against a real log.

1. On the current version, save a workout, a meal, steps, cardio and a measurement. Change a target and an exercise choice, then leave another workout unfinished.
2. Load the proposed version in the same test installation at the same origin. Keep its storage intact and confirm the new version is running.
3. Check workout labels, sets, daily totals, measurements and settings. Resume the unfinished workout and verify its inputs. Save a new entry, reload and confirm both old and new records remain.
4. Confirm that no test values appear in network requests. For offline changes, wait for **Ready offline**, disconnect and reload. Confirm the app opens and the log is still available.

## Contributing

Start each task on a separate branch from the latest `main`. Open a pull request using the [review template](.github/pull_request_template.md). Describe what changed, which checks passed and what remains unverified. Leave the pull request open for owner review. Merge only when the owner explicitly requests it. See [AGENTS.md](AGENTS.md) for the full workflow.

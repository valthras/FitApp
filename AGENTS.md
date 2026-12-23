# FitApp change workflow

- Start each new task on a separate branch from the latest `main`. Use a short, descriptive name such as `codex/fix-workout-timer`. For review feedback, keep using the existing pull request branch.
- Commit changes to the task branch. Do not push directly to `main`.
- Check the diff and test the affected behavior. For changes to offline support, include an offline reload in the checks.
- Open a pull request targeting `main`. Summarize the change, how you verified it, and any checks you could not run. Share the pull request link with the owner.
- Leave the pull request open for the owner's review. Do not merge or enable auto-merge unless the owner explicitly requests it.

## Keep user data on the device

- All user data and logs must stay on the device where they were created. Never send them off the device through network requests, URLs, cloud sync, analytics, crash reports, or third-party services. Requests for static app files must contain no user data.
- Preserve existing records across updates to the installed Home Screen app. Keep the same origin and maintain access to the data stored under `formwork.log.v1` in `localStorage`. Never clear or overwrite a log because it could not be read.
- Use synthetic data for testing. If a change could expose user data or make existing records inaccessible, stop and flag the risk before proceeding.

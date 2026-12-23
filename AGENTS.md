# FitApp change workflow

- Start each new task on a separate branch from the latest `main`. Use a short, descriptive name such as `codex/fix-workout-timer`. For review feedback, keep using the existing pull request branch.
- Commit changes to the task branch. Do not push directly to `main`.
- Check the diff and test the affected behavior. For changes to offline support, include an offline reload in the checks.
- Open a pull request targeting `main`. Summarize the change, how you verified it, and any checks you could not run. Share the pull request link with the owner.
- Leave the pull request open for the owner's review. Do not merge or enable auto-merge unless the owner explicitly requests it.

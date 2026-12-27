---
name: commit-and-pr
description: Turns finished work into clean commits and a pull request that a reviewer can understand quickly. Use when asked to commit, split up changes, write a commit message, or open or describe a pull request.
---

# Commit and pull request

Commit, push or open a pull request only if the user asked for that step. "Commit this" does not include pushing.

## Commit

1. Read `git status` and the whole diff. Read the last ten commit messages and follow their style.
2. Leave out what does not belong: debug output, unrelated edits, build files, `.env`. Ask about changes you did not make and can't explain.
3. Make one commit per idea. If the message needs "and", it is probably two commits.
4. Stage files by name, not with `git add .`. Commit in a separate command, so commit-guard sees exactly what is staged.
5. If you are on the main branch and the project uses pull requests, make a branch first.

Message: what changes for the person who uses or reads the code, in the present tense, up to about 70 characters. Add a body only when the reason is not obvious, and explain the reason, not the diff.

- Good: `Accept a comma as the decimal sign in amounts`
- Weak: `fix bug`, `update parser.ts`, `various improvements`

If commit-guard stops the commit, fix the cause. Do not work around it, and do not add the allow comment without asking the user.

## Pull request

Run the project's checks first. Then write:

- **Title:** the result, like a commit message
- **Why:** the problem, in one or two sentences
- **What changed:** only what the reviewer needs in order to read the diff
- **How it was tested:** the commands and their real results, and what was not tested
- **Look at:** the risky part, if there is one
- Pictures before and after, for anything visible

Never write that tests pass if you did not run them. Link the issue if there is one.

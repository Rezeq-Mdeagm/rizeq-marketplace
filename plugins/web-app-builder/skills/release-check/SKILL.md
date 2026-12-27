---
name: release-check
description: Checks a Supabase and Vercel project before it goes live and gives a clear yes or no with the evidence.
disable-model-invocation: true
argument-hint: "[branch or pull request]"
---

# Release check

Decide whether $ARGUMENTS (or the current branch, if nothing is given) is ready to go live. Check only. Do not deploy, run migrations on a live database, or change settings.

1. **Scope.** List what changed since the live version, in plain words. Note database changes separately.
2. **Automatic checks.** Run the project's own lint, type check, tests and production build. Quote the real result of each. If one does not exist, say so.
3. **Database.** Read the new migrations.
   - Does the live website keep working between the migration and the new version? Add columns first and remove old ones in a later release.
   - Is any step destructive, or slow on a full table?
   - Follow the `supabase-safety` skill for access rules.
4. **Settings.** Compare the environment variables that the code reads with `.env.example`, and list any that must be added on Vercel or in Supabase. Variables that start with `NEXT_PUBLIC_` or `VITE_` are visible to everyone, so confirm that none is a secret.
5. **Use it.** Open the preview or the local production build. Walk through the main path on a phone width and a desktop width, in every language direction the app supports. Watch the console.
6. **Way back.** Write down how to undo this release, including the database part.

Answer with:

- **Ready**, **Ready after these steps**, or **Not ready**, in the first line
- What must happen before, in order, and who has to do it
- What you checked, with results
- What you could not check

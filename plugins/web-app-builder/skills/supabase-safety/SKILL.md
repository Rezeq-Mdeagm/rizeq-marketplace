---
name: supabase-safety
description: Writes and reviews Supabase tables, row level security, database functions and Edge Functions so they stay safe when someone skips the app and calls the API directly. Use when creating or changing a migration, policy, RPC or Edge Function, when a list stops at 1,000 rows, when saves happen twice, or when queries get slow with real data.
---

# Supabase safety

The public key is in every visitor's browser, so assume people call the API without the app. A hidden button protects nothing. Every rule must hold in the database.

## Check first

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-migrations.mjs" supabase/migrations
```

It reports tables without row level security, unsafe `security definer` functions, open or slow policies, and money stored as a float. It reads text only, so a clean result is a start, not proof.

## Access

- Turn on row level security in the same migration that creates the table. Then `revoke all … from anon, authenticated` and grant back only what is needed.
- Write one policy per action. An `update` policy needs `with check` as well as `using`, or a row can be moved to another owner.
- Check every id that arrives from outside. If a row points at a customer, confirm that the customer belongs to the same account.
- Write `(select auth.uid())`, not `auth.uid()`. The first runs once per query, the second once per row, which can turn milliseconds into a timeout.
- Give `security definer` functions `set search_path = ''`, full table names, a check of the caller, and `revoke execute … from public, anon`. Keep helpers in a schema that the API does not expose.
- When history matters, such as payments, let the app insert through a function only. No direct update or delete, not even for staff.
- An email address proves nothing until it is confirmed. An invite needs a confirmed address or a secret code.

## Saving

- **Saved twice:** on a weak connection the answer gets lost and people tap again. Send an id made on the device with each save, and put a unique constraint on it.
- **Two people at once:** let a constraint or a row lock decide. Reading first and writing after leaves a gap.
- **Several steps that belong together:** one database function, so either all of it happens or none of it.
- Handle expected errors by code: `23505` is a duplicate, `23P01` is an overlap. Tell the person what to do next.

## Size

- The API returns at most 1,000 rows by default, with no error. Page with `.range()` and a fixed order until a short page arrives. Do totals in the database.
- Index the columns that policies and filters use.
- Before you call something fast, fill a local database with thousands of rows and measure as a signed-in user. The service key skips the policies and hides the slow part.

## Edge Functions

- Check the caller first: the user's token, a signature, or a shared secret for scheduled jobs. Compare secrets in constant time.
- Keep the service role key inside the function. Never log it, and never send it to the browser.
- A job should record "sent" only after the other service confirmed it, and a second run should retry what failed.

## Prove it

Test as each role: owner, another account, a signed-in stranger, and nobody. For every rule, write one test that must succeed and one that must be refused. Use a local database (`supabase start`), never live customer data. Before you change a live database, show the migration and wait for a yes.

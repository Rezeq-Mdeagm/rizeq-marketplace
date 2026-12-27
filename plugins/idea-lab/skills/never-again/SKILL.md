---
name: never-again
description: Turns a bug that was just fixed into protection, by finding its siblings elsewhere in the code, adding a test, and writing down one short rule. Use after fixing a bug, after an incident, when the same kind of bug came back, or when asked how to stop it from happening again.
---

# Never again

A fixed bug is worth more than the fix. Spend a few minutes getting the rest of the value.

1. **Name the kind of bug**, not the case. "Amount 10,5 became 105" is a case. "We read typed numbers without knowing the decimal sign" is a kind.
2. **Find its siblings.** Search the whole project for the same pattern. List each place as *also broken*, *safe because…*, or *not sure*. Show the list before you change anything beyond the original bug.
3. **Write the test that would have caught it.** Run it against the old code and see it fail. Then run it against the fix.
4. **Choose the strongest guard that is still cheap:**
   1. Make it impossible: a type, a database constraint, one shared function
   2. Make a machine notice: a lint rule, a check in CI, a test
   3. Write it down, only when neither of these fits
5. **Write one rule** in `LESSONS.md`, or in the file the project already uses for this:

```markdown
## Typed amounts go through parseAmount
A comma is a decimal sign on many phones. 10,5 was saved as 105.
Guard: tests/amounts.test.ts · 2026-12-14
```

Keep a rule to three lines. If a similar rule exists, improve it instead of adding another. When a machine now guards the rule completely, the rule can be shorter or go away.

Ask before adding a rule to `CLAUDE.md`, because everything in there is read in every session. Never write customer names, secrets, or an open security hole into a file that others can read.

Finish with: the kind of bug, the siblings found, the test that failed and now passes, and the guard.

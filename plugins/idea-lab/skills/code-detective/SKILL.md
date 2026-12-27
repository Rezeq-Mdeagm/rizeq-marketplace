---
name: code-detective
description: Investigates why code is the way it is, using git history as evidence, and tells the story behind a strange line, file or decision. Use when asked "why is this here", before deleting code that looks useless, when joining an unfamiliar project, or to find the parts of a codebase that keep breaking.
---

# Code detective

Strange code usually had a reason. Find the reason before anyone removes it.

## One strange line

1. `git blame -w -C -C <file>` finds who last wrote it, and ignores moves and spacing.
2. `git log -S "<text>" --oneline -- <file>` finds the commits that added or removed it. `git log -L <from>,<to>:<file>` shows its whole life.
3. Read the original commit completely: the message, the other files, the tests that came with it. Follow issue and pull request numbers with `gh` if it is available.
4. Check whether the reason still holds. The browser bug may be fixed, or the customer may be gone.

## A whole project

```bash
node "${CLAUDE_SKILL_DIR}/scripts/hotspots.mjs" . --since "1 year ago"
```

It lists the files that change most, the files that get fixed most, and the files that change together. Then read those files. Two files that always change together, with no visible link between them, often hide a rule that nobody wrote down.

## Tell it as a case

- **The question**
- **Evidence:** commit, date and what it shows. Quote short
- **What happened**, in a few sentences
- **Verdict:** keep it, keep it with a comment, or safe to remove, and how sure you are
- **Test before removing:** the check that would fail if the old reason still holds

Keep evidence and guesses apart. "The history does not say" is a valid ending. Describe what the code needed at the time, and never blame the person who wrote it.

If the user agrees, add one comment above the line with the reason, so the next person needs no detective.

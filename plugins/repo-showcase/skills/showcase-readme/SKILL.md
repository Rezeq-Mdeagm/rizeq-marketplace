---
name: showcase-readme
description: Writes or improves a README so that a visitor understands the project in half a minute and can trust what it says. Use when creating or improving a README, preparing a repository for a portfolio, CV or public release, or adding screenshots to a repository.
---

# Showcase README

## Start with the facts

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-repo.mjs" .
```

It reports broken links, pictures without a description, a missing introduction or license, and build files or secrets that were committed by accident.

Then read the code, run the project and look at it. Write only what you saw. If the old README claims something the code does not do, tell the user.

## Order

1. **Name**, and one or two sentences: what it is, who it is for, and what you can do with it. No slogans.
2. **Live link**, if there is one and it works. Open it first.
3. **One strong picture** of the project in use.
4. **Built with**, in one line.
5. **Run it**: the shortest commands that work from a fresh clone. Test them in a new folder. Name the required versions and settings.
6. **How it works**: the two or three decisions an engineer would ask about, and a small table of the main folders.
7. **Tests**: how to run them and what they cover.
8. **Known limits**: what is missing or untested. This builds more trust than any feature list.
9. **Credits and license.** Name the author of every model, font, sound and dataset that is not yours.

Leave out sections that would be empty. For a course project, say so, and describe your own part of the work.

## Pictures

- Take them from the running project with invented data, never with real names, phone numbers or emails.
- Use the same size and style, and keep each file under about 500 KB.
- Describe what is in the picture: "The owner's list with today's bookings", not "screenshot 3".

## Words

- Plain sentences, and numbers where you have them. "Two players can't book the same seat, because a database constraint refuses the second one" says more than "robust booking system".
- No "blazingly fast", "production-ready" or "AI-powered", unless you show what that means.
- Badges only if they are live and say something useful.

## The page around it

Suggest a one-sentence description, a website link and up to eight topics for the repository. Ask before changing them on GitHub, adding a license, or making anything public. The license is the owner's choice. Explain the options briefly.

Run the checker again at the end, and list what is left for the user to do.
